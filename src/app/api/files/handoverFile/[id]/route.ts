import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/api-auth";
import { canViewProposal } from "@/lib/proposal-access";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const guard = requireUser(req);
  if (guard instanceof Response) return guard;

  try {
    const id = Number((await params).id);

    if (Number.isNaN(id)) {
      return new Response("Invalid id", { status: 400 });
    }

    const file = await prisma.file.findUnique({
      where: { id },
    });

    if (!file) {
      return new Response("File not found", { status: 404 });
    }

    // Route này dành cho biên bản bàn giao; file thuộc đề xuất thì phải có quyền xem đề xuất
    if (file.proposalId && !(await canViewProposal(guard.id, file.proposalId))) {
      return new Response("Bạn không có quyền tải file này", { status: 403 });
    }

    // 🔹 CHUYỂN data -> ArrayBuffer "chuẩn"
    const safeArray = new Uint8Array(file.data); // tạo bản copy an toàn
    const arrayBuffer = safeArray.buffer;

    return new Response(arrayBuffer, {
      status: 200,
      headers: {
        "Content-Type": file.mimeType,
        // Tên file tiếng Việt phải mã hóa, nếu không header lỗi → không tải được
        "Content-Disposition": `attachment; filename="${file.filename.replace(
          /[^\x20-\x7e]|"/g,
          "_",
        )}"; filename*=UTF-8''${encodeURIComponent(file.filename)}`,
        "Content-Length": file.fileSize.toString(),
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("GET /api/files/[id] error:", err);
    return new Response("Server error", { status: 500 });
  }
}
