/* eslint-disable @typescript-eslint/no-explicit-any */
import nodemailer from "nodemailer";
import { prisma } from "@/lib/prisma";
import {
  extractInternalLink,
  htmlToSnippet,
  sendPushToEmployees,
} from "@/lib/push";
import { safeNotificationLink } from "@/lib/notification-link";

export const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS, // ưu tiên App Password nếu Gmail
  },
});

export interface SendEmailOptions {
  to?: string[];
  bcc?: string[];
  cc?: string[];
  subject: string;
  html: string;
  retry?: number;
  /**
   * Bắt buộc gửi mail, bỏ qua cài đặt "tắt thông báo mail" của người nhận
   * (vd: đặt lại mật khẩu, kích hoạt tài khoản).
   */
  force?: boolean;
  /**
   * Thông báo nổi đi kèm. Mặc định: tiêu đề = subject, nội dung = tóm tắt email.
   * Truyền object để đổi nội dung (vd không lộ mật khẩu), false để không gửi.
   */
  push?: false | { title?: string; body?: string; link?: string };
}

const norm = (e: string) => e.trim().toLowerCase();

const splitEmails = (list?: string[]) =>
  (list ?? [])
    .flatMap((x) => String(x ?? "").split(/[,;]/))
    .map(norm)
    .filter((e) => e.includes("@"));

/** Nhân viên ứng với các email + cài đặt nhận thông báo của họ */
async function resolveRecipients(emails: string[]) {
  if (!emails.length) return [];
  const rows = await prisma.contactInfo.findMany({
    where: { email: { in: emails }, employee: { isActive: true } },
    select: {
      email: true,
      employeeId: true,
      employee: {
        select: {
          notificationPreference: {
            select: { emailEnabled: true, pushEnabled: true },
          },
        },
      },
    },
  });
  return rows.map((r) => ({
    email: norm(r.email ?? ""),
    employeeId: r.employeeId,
    emailEnabled: r.employee.notificationPreference?.emailEnabled ?? true,
    pushEnabled: r.employee.notificationPreference?.pushEnabled ?? true,
  }));
}

async function deliver(mailOptions: any, retry: number): Promise<any> {
  try {
    return await transporter.sendMail(mailOptions);
  } catch (error) {
    if (retry > 0) {
      await new Promise((r) => setTimeout(r, 1500));
      return deliver(mailOptions, retry - 1);
    }
    throw error;
  }
}

/**
 * Gửi email hệ thống. Người nhận là nhân viên trong hệ thống sẽ nhận thêm
 * thông báo nổi (nếu bật). Ai tắt "thông báo mail" thì không nhận mail nữa,
 * trừ khi `force` (đặt lại mật khẩu...).
 */
export async function sendEmail({
  to,
  bcc,
  cc,
  subject,
  html,
  retry = 3,
  force = false,
  push,
}: SendEmailOptions) {
  const all = [...new Set([...splitEmails(to), ...splitEmails(cc), ...splitEmails(bcc)])];

  let recipients: Awaited<ReturnType<typeof resolveRecipients>> = [];
  try {
    recipients = await resolveRecipients(all);
  } catch (err) {
    // Lỗi tra cứu không được chặn việc gửi mail
    console.error("[mail] resolve recipients failed:", err);
  }

  // ── Hộp thông báo trong app + thông báo nổi ──
  const pushTask = (async () => {
    if (push === false) return;
    const ids = [...new Set(recipients.map((r) => r.employeeId))];
    if (!ids.length) return;

    const title = (
      push?.title ?? (subject.replace(/^\s*\[[^\]]*\]\s*/, "") || subject)
    ).slice(0, 200);
    const body = (push?.body ?? htmlToSnippet(html)).slice(0, 1000);
    const link = safeNotificationLink(
      push?.link ?? extractInternalLink(html) ?? "/dashboard",
    ).slice(
      0,
      300,
    );

    // Lưu vào hộp thông báo (chuông) của từng người nhận
    const rows = await Promise.all(
      ids.map((employeeId) =>
        prisma.userNotification.create({
          data: { employeeId, type: "EMAIL", title, body, link },
          select: { id: true, employeeId: true },
        }),
      ),
    );

    const pushIds = new Set(
      recipients.filter((r) => r.pushEnabled).map((r) => r.employeeId),
    );
    await Promise.all(
      rows
        .filter((r) => pushIds.has(r.employeeId))
        .map((r) =>
          sendPushToEmployees([r.employeeId], {
            title,
            body,
            link,
            tag: `noti-${r.id}`,
            notificationId: r.id,
          }),
        ),
    );
  })().catch((err) => console.error("[mail] notify failed:", err));

  // ── Lọc người đã tắt thông báo mail ──
  let finalTo = to;
  let finalCc = cc;
  let finalBcc = bcc;
  if (!force && recipients.length) {
    const byEmail = new Map<string, boolean[]>();
    recipients.forEach((r) =>
      byEmail.set(r.email, [...(byEmail.get(r.email) ?? []), r.emailEnabled]),
    );
    // email dùng chung nhiều người: chỉ bỏ khi tất cả đều tắt
    const muted = new Set(
      [...byEmail.entries()]
        .filter(([, flags]) => flags.every((f) => !f))
        .map(([e]) => e),
    );
    if (muted.size) {
      const keep = (list?: string[]) =>
        list
          ? splitEmails(list).filter((e) => !muted.has(e))
          : list;
      finalTo = keep(to);
      finalCc = keep(cc);
      finalBcc = keep(bcc);
    }
  }

  const hasMailRecipient =
    !!finalTo?.length || !!finalCc?.length || !!finalBcc?.length;

  try {
    if (!hasMailRecipient) return { skipped: true as const };
    return await deliver(
      {
        from: `HRM <${process.env.EMAIL_USER}>`,
        to: finalTo,
        bcc: finalBcc,
        cc: finalCc,
        subject,
        html,
      },
      retry,
    );
  } finally {
    await pushTask;
  }
}
