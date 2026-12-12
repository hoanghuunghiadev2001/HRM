/* eslint-disable @typescript-eslint/no-explicit-any */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import jwt from "jsonwebtoken";
import { canViewProposal } from "@/lib/proposal-access";
import { PDFDocument, rgb, degrees } from "pdf-lib";
import fs from "fs";
import path from "path";
import fontkit from "@pdf-lib/fontkit";
import dayjs from "dayjs";
import QRCode from "qrcode";
import {
  appBaseUrl,
  ensureVerifyCode,
  formatCode,
  verifyPageUrl,
} from "@/lib/proposal-verify";
import utc from "dayjs/plugin/utc";
import timezone from "dayjs/plugin/timezone";

dayjs.extend(utc);
dayjs.extend(timezone);

const JWT_SECRET = process.env.JWT_SECRET || "your-secret-key";

// Helper: Chuẩn hóa dữ liệu sang Uint8Array
function normalizeToUint8Array(input: unknown): Uint8Array {
  if (input instanceof Uint8Array) return input;
  if (input instanceof ArrayBuffer) return new Uint8Array(input);
  if (typeof Buffer !== "undefined" && Buffer.isBuffer(input))
    return new Uint8Array(input);
  if (Array.isArray(input)) return Uint8Array.from(input);
  return new Uint8Array(Buffer.from(input as any));
}

// Helper: Vẽ văn bản tự xuống dòng (Cải tiến hỗ trợ trả về tọa độ Y mới)
function drawWrappedText({
  page,
  text,
  x,
  y,
  maxWidth,
  font,
  size = 12,
  lineHeight,
  color = rgb(0, 0, 0),
}: any) {
  if (!text) return y;
  if (!lineHeight) lineHeight = Math.round(size * 1.3);
  const paragraphs = text.split(/\r?\n/);
  let currentY = y;

  for (const para of paragraphs) {
    const words = para.split(" ");
    let line = "";
    for (const word of words) {
      const testLine = line ? `${line} ${word}` : word;
      const width = font.widthOfTextAtSize(testLine, size);
      if (width > maxWidth) {
        page.drawText(line, { x, y: currentY, size, font, color });
        currentY -= lineHeight;
        line = word;
      } else {
        line = testLine;
      }
    }
    if (line) {
      page.drawText(line, { x, y: currentY, size, font, color });
      currentY -= lineHeight;
    }
  }
  return currentY;
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const id = Number((await params).id);
  const token =
    req.cookies.get("token-hrm")?.value ||
    req.headers.get("authorization")?.split(" ")[1];

  if (!token)
    return NextResponse.json(
      { message: "Không có quyền truy cập" },
      { status: 401 },
    );

  try {
    const decoded = jwt.verify(token, JWT_SECRET) as { id: number };

    // In bản đề xuất: chỉ người liên quan / được cấp quyền xem tất cả
    if (!(await canViewProposal(decoded.id, id)))
      return NextResponse.json(
        { error: "Bạn không có quyền xem đề xuất này" },
        { status: 403 },
      );

    const proposal = await prisma.proposal.findUnique({
      where: { id },
      include: {
        proposer: true,
        signers: { include: { signer: true }, orderBy: { level: "asc" } },
        approvers: { include: { approver: true }, orderBy: { level: "asc" } },
        files: true,
        vehicle: true,
        paidBy: { select: { name: true } },
      },
    });

    if (!proposal)
      return NextResponse.json(
        { error: "Đề xuất không tồn tại" },
        { status: 404 },
      );

    // --- CHỐNG GIAN LẬN BẢN IN: mã xác thực + ghi nhận lần in ---
    const verifyCode = await ensureVerifyCode(proposal.id);
    const [printed, printer] = await prisma.$transaction([
      prisma.proposal.update({
        where: { id: proposal.id },
        data: { printCount: { increment: 1 }, lastPrintedAt: new Date() },
        select: { printCount: true },
      }),
      prisma.employee.findUnique({
        where: { id: decoded.id },
        select: { name: true },
      }),
      prisma.proposalPrintLog.create({
        data: { proposalId: proposal.id, printedById: decoded.id },
      }),
    ]);
    const isApproved = proposal.status === "approved";
    const verifyUrl = verifyPageUrl(appBaseUrl(req), verifyCode);
    const codeLabel = formatCode(verifyCode);
    const printedLine = `In lần ${printed.printCount} lúc ${dayjs()
      .tz("Asia/Ho_Chi_Minh")
      .format("HH:mm DD/MM/YYYY")} bởi ${printer?.name ?? "N/A"}`;

    let filesToProcess = proposal.files || [];

    if (filesToProcess.length === 0 && (proposal as any).fileId) {
      const legacyFile = await prisma.file.findUnique({
        where: { id: (proposal as any).fileId },
      });
      if (legacyFile) filesToProcess = [legacyFile];
    }

    // Khởi tạo PDF
    const mergedPdf = await PDFDocument.create();
    mergedPdf.registerFontkit(fontkit);

    // Load Fonts (Đảm bảo đường dẫn chính xác)
    const fontRegular = await mergedPdf.embedFont(
      fs.readFileSync(path.resolve("./fonts/NotoSans-Regular.ttf")),
    );
    const fontBold = await mergedPdf.embedFont(
      fs.readFileSync(path.resolve("./fonts/NotoSans-Bold.ttf")),
    );

    const margin = 50;
    const pageWidth = 595.28; // A4
    const pageHeight = 841.89;
    const mainBlue = rgb(0.05, 0.23, 0.45); // Màu xanh chuyên nghiệp

    // --- BƯỚC 1: TẠO TRANG TÓM TẮT ---
    const currentPage = mergedPdf.addPage([pageWidth, pageHeight]);
    let currentY = 780;

    // Vẽ Border trang
    currentPage.drawRectangle({
      x: 25,
      y: 25,
      width: pageWidth - 50,
      height: pageHeight - 50,
      borderColor: rgb(0.85, 0.85, 0.85),
      borderWidth: 1,
    });

    // 1. Tiêu đề chính (Xử lý xuống dòng)
    currentY = drawWrappedText({
      page: currentPage,
      text: proposal.title.toUpperCase(),
      x: margin,
      y: currentY,
      maxWidth: pageWidth - margin * 2,
      font: fontBold,
      size: 16,
      color: mainBlue,
      lineHeight: 22,
    });

    currentY -= 10;
    currentPage.drawLine({
      start: { x: margin, y: currentY },
      end: { x: pageWidth - margin, y: currentY },
      thickness: 2,
      color: mainBlue,
    });
    currentY -= 30;

    // 2. Thông tin chung (Dạng Grid nhẹ)
    const drawMeta = (label: string, value: string) => {
      currentPage.drawText(label, {
        x: margin,
        y: currentY,
        size: 10,
        font: fontBold,
        color: rgb(0.4, 0.4, 0.4),
      });
      currentPage.drawText(value || "---", {
        x: margin + 110,
        y: currentY,
        size: 10,
        font: fontRegular,
      });
      currentY -= 18;
    };

    drawMeta("Mã hồ sơ:", `REQ-${proposal.id.toString().padStart(5, "0")}`);
    drawMeta("Người đề xuất:", proposal.proposer?.name || "N/A");
    drawMeta(
      "Ngày tạo:",
      dayjs(proposal.createdAt)
        .tz("Asia/Ho_Chi_Minh")
        .format("DD/MM/YYYY HH:mm"),
    );
    if (proposal.vehicle) {
      drawMeta("Phương tiện:", (proposal.vehicle as any).plateNumber);
    }
    currentY -= 10;

    // 3. Nội dung mô tả
    if (proposal.description) {
      currentPage.drawRectangle({
        x: margin,
        y: currentY - 5,
        width: 100,
        height: 16,
        color: rgb(0.9, 0.93, 0.95),
      });
      currentPage.drawText("MÔ TẢ CHI TIẾT", {
        x: margin + 5,
        y: currentY,
        size: 9,
        font: fontBold,
        color: mainBlue,
      });
      currentY -= 20;

      currentY = drawWrappedText({
        page: currentPage,
        text: proposal.description,
        x: margin,
        y: currentY,
        maxWidth: pageWidth - margin * 2,
        font: fontRegular,
        size: 11,
        lineHeight: 16,
      });
    }

    // 4. Danh sách phê duyệt (Dạng Timeline)
    currentY -= 30;
    currentPage.drawText("TIẾN TRÌNH PHÊ DUYỆT", {
      x: margin,
      y: currentY,
      size: 12,
      font: fontBold,
      color: mainBlue,
    });
    currentY -= 15;

    const participants = [
      ...proposal.signers.map((s) => ({
        name: s.signer.name,
        role: "Người ký",
        status: s.status,
        date: s.signedAt,
      })),
      ...proposal.approvers.map((a) => ({
        name: a.approver.name,
        role: "Người duyệt",
        status: a.status,
        date: a.approvedAt,
      })),
    ];

    participants.forEach((p) => {
      let statusLabel = "ĐANG CHỜ";
      if (p.status === "approved") {
        statusLabel = "ĐÃ DUYỆT";
      }
      if (p.status === "rejected") {
        statusLabel = "TỪ CHỐI";
      }

      currentPage.drawText(`${p.role}: ${p.name}`, {
        x: margin + 15,
        y: currentY,
        size: 10,
        font: fontRegular,
      });

      const timeStr = p.date
        ? dayjs(p.date).tz("Asia/Ho_Chi_Minh").format("DD/MM/YYYY HH:mm")
        : "---";
      const rightText = `${statusLabel} | ${timeStr}`;
      const rightTextWidth = fontRegular.widthOfTextAtSize(rightText, 9);

      currentPage.drawText(rightText, {
        x: pageWidth - margin - rightTextWidth,
        y: currentY,
        size: 9,
        font: fontRegular,
      });
      currentY -= 18;
    });

    // 5. Khối xác thực bản in (QR lớn + hướng dẫn cho kế toán)
    const qrPng = await QRCode.toBuffer(verifyUrl, {
      errorCorrectionLevel: "M",
      margin: 1,
      width: 360,
    });
    const qrImage = await mergedPdf.embedPng(qrPng);
    {
      const boxH = 118;
      const boxY = Math.max(currentY - 30 - boxH, 60);
      currentPage.drawRectangle({
        x: margin,
        y: boxY,
        width: pageWidth - margin * 2,
        height: boxH,
        borderColor: isApproved ? rgb(0.13, 0.55, 0.13) : rgb(0.8, 0.1, 0.1),
        borderWidth: 1.5,
        color: isApproved ? rgb(0.95, 0.99, 0.95) : rgb(1, 0.95, 0.95),
      });
      const qrSize = 98;
      currentPage.drawImage(qrImage, {
        x: pageWidth - margin - qrSize - 10,
        y: boxY + 10,
        width: qrSize,
        height: qrSize,
      });
      let ty = boxY + boxH - 22;
      const tx = margin + 12;
      currentPage.drawText("XÁC THỰC BẢN IN", {
        x: tx,
        y: ty,
        size: 11,
        font: fontBold,
        color: mainBlue,
      });
      ty -= 20;
      currentPage.drawText(
        isApproved
          ? "Trạng thái lúc in: ĐÃ DUYỆT"
          : proposal.status === "cancelled"
            ? "Trạng thái lúc in: ĐÃ RÚT - KHÔNG CÒN HIỆU LỰC"
            : "Trạng thái lúc in: CHƯA DUYỆT - KHÔNG DÙNG ĐỂ THANH TOÁN",
        {
          x: tx,
          y: ty,
          size: 10,
          font: fontBold,
          color: isApproved ? rgb(0.1, 0.45, 0.1) : rgb(0.8, 0.1, 0.1),
        },
      );
      ty -= 18;
      currentPage.drawText(`Mã xác thực: ${codeLabel}`, {
        x: tx,
        y: ty,
        size: 12,
        font: fontBold,
      });
      ty -= 16;
      drawWrappedText({
        page: currentPage,
        text: "Kế toán: quét mã QR (hoặc vào HRM > Xác thực đề xuất và gõ mã) để đối chiếu trạng thái, số tiền, file gốc và đánh dấu đã thanh toán. Chỉ thanh toán khi trên HRM hiện ĐÃ DUYỆT và CHƯA THANH TOÁN.",
        x: tx,
        y: ty,
        maxWidth: pageWidth - margin * 2 - qrSize - 40,
        font: fontRegular,
        size: 8.5,
        lineHeight: 11,
        color: rgb(0.25, 0.25, 0.25),
      });
    }

    // --- BƯỚC 2: GỘP CÁC FILE ĐÍNH KÈM ---
    if (filesToProcess.length > 0) {
      for (const fileRecord of filesToProcess) {
        try {
          const fileData = normalizeToUint8Array(fileRecord.data);
          if (fileRecord.mimeType === "application/pdf") {
            const sourcePdf = await PDFDocument.load(fileData);
            const copiedPages = await mergedPdf.copyPages(
              sourcePdf,
              sourcePdf.getPageIndices(),
            );
            copiedPages.forEach((p) => mergedPdf.addPage(p));
          } else if (fileRecord.mimeType.startsWith("image/")) {
            const img =
              fileRecord.mimeType === "image/png"
                ? await mergedPdf.embedPng(fileData)
                : await mergedPdf.embedJpg(fileData);
            const imgPage = mergedPdf.addPage([pageWidth, pageHeight]);
            const dims = img.scaleToFit(
              pageWidth - margin * 2,
              pageHeight - margin * 2,
            );
            imgPage.drawImage(img, {
              x: (pageWidth - dims.width) / 2,
              y: (pageHeight - dims.height) / 2,
              width: dims.width,
              height: dims.height,
            });
          }
        } catch (err) {
          console.error(`Error processing file ${fileRecord.filename}:`, err);
        }
      }
    }

    // --- BƯỚC 3: FOOTER, QR & DẤU CHỐNG GIAN LẬN TRÊN MỌI TRANG ---
    const totalPages = mergedPdf.getPageCount();
    const red = rgb(0.8, 0.1, 0.1);

    mergedPdf.getPages().forEach((page, index) => {
      const { width: w, height: h } = page.getSize();

      // Chưa duyệt xong -> chữ chéo to "BẢN NHÁP" trên mọi trang
      if (!isApproved) {
        const t1 =
          proposal.status === "cancelled"
            ? "ĐÃ RÚT - KHÔNG CÒN HIỆU LỰC"
            : "BẢN NHÁP - CHƯA DUYỆT";
        const t2 = "KHÔNG DÙNG ĐỂ THANH TOÁN";
        const s1 = Math.min(w, h) / 11;
        const s2 = s1 * 0.55;
        const diag = Math.atan2(h, w);
        const cx = w / 2;
        const cy = h / 2;
        const at = (txt: string, size: number, dy: number) => {
          const tw = fontBold.widthOfTextAtSize(txt, size);
          return {
            x: cx - (tw / 2) * Math.cos(diag) + dy * Math.sin(diag),
            y: cy - (tw / 2) * Math.sin(diag) - dy * Math.cos(diag),
          };
        };
        const rot = degrees((diag * 180) / Math.PI);
        page.drawText(t1, {
          ...at(t1, s1, 0),
          size: s1,
          font: fontBold,
          color: red,
          opacity: 0.16,
          rotate: rot,
        });
        page.drawText(t2, {
          ...at(t2, s2, s1 * 1.1),
          size: s2,
          font: fontBold,
          color: red,
          opacity: 0.16,
          rotate: rot,
        });
      }

      // Đã thanh toán mà in lại -> dấu đỏ góc trên
      if (proposal.paidAt) {
        const paid = `ĐÃ THANH TOÁN ${dayjs(proposal.paidAt)
          .tz("Asia/Ho_Chi_Minh")
          .format("DD/MM/YYYY")}${proposal.paidBy ? ` - ${proposal.paidBy.name}` : ""}`;
        const pw = fontBold.widthOfTextAtSize(paid, 10);
        page.drawRectangle({
          x: w - pw - 40,
          y: h - 42,
          width: pw + 16,
          height: 20,
          borderColor: red,
          borderWidth: 1.5,
          color: rgb(1, 1, 1),
          opacity: 0.9,
        });
        page.drawText(paid, {
          x: w - pw - 32,
          y: h - 36,
          size: 10,
          font: fontBold,
          color: red,
        });
      }

      // QR nhỏ góc dưới phải mỗi trang (nền trắng để quét được)
      const q = 46;
      page.drawRectangle({
        x: w - q - 22,
        y: 10,
        width: q + 4,
        height: q + 4,
        color: rgb(1, 1, 1),
      });
      page.drawImage(qrImage, { x: w - q - 20, y: 12, width: q, height: q });

      const left = `Mã xác thực: ${codeLabel}  |  Quét QR để kiểm tra trên HRM  |  ${printedLine}`;
      const right = `Trang ${index + 1} / ${totalPages}`;
      const fs7 = 6.5;
      page.drawRectangle({
        x: 20,
        y: 14,
        width: Math.min(fontRegular.widthOfTextAtSize(left, fs7) + 8, w - q - 50),
        height: 18,
        color: rgb(1, 1, 1),
        opacity: 0.85,
      });
      page.drawText(left, {
        x: 24,
        y: 24,
        size: fs7,
        font: fontRegular,
        color: rgb(0, 0, 0),
      });
      page.drawText(right, {
        x: 24,
        y: 16,
        size: fs7,
        font: fontRegular,
        color: rgb(0.3, 0.3, 0.3),
      });
    });

    const pdfBytes = await mergedPdf.save();
    return new Response(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="HS-${proposal.id}-${dayjs().format("DDMMYY")}.pdf"`,
      },
    });
  } catch (err) {
    console.error("Export Error:", err);
    return NextResponse.json(
      { error: "Lỗi hệ thống khi xuất file" },
      { status: 500 },
    );
  }
}
