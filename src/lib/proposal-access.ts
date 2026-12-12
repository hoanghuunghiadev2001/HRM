// Ai được xem đề xuất:
//  - Người liên quan: người đề xuất, người tạo hộ, người ký, người duyệt
//  - Người được Admin cấp quyền "xem tất cả đề xuất" (bảng ProposalViewer), theo chi nhánh của người đề xuất
// Admin KHÔNG tự động xem được tất cả — phải có trong danh sách như mọi người.
import { prisma } from "@/lib/prisma";
import type { BrandType, Prisma } from "../../generated/prisma";

/** null = không có quyền xem tất cả; { brand: null } = tất cả chi nhánh */
export type ProposalViewScope = { brand: BrandType | null } | null;

export async function getProposalViewScope(userId: number): Promise<ProposalViewScope> {
  const row = await prisma.proposalViewer
    .findUnique({ where: { employeeId: userId }, select: { brand: true } })
    .catch((e) => {
      // chưa chạy proposal_viewer.sql → coi như không có quyền, không làm hỏng trang
      console.error("⚠️ Không đọc được ProposalViewer:", e);
      return null;
    });
  return row ? { brand: row.brand } : null;
}

/** Đề xuất mình liên quan */
export const relatedWhere = (userId: number): Prisma.ProposalWhereInput => ({
  OR: [
    { proposerId: userId },
    { createdById: userId },
    { signers: { some: { signerId: userId } } },
    { approvers: { some: { approverId: userId } } },
  ],
});

/** Đề xuất trong phạm vi "xem tất cả" */
export const scopeWhere = (scope: NonNullable<ProposalViewScope>): Prisma.ProposalWhereInput =>
  scope.brand ? { proposer: { brand: scope.brand } } : {};

/** Điều kiện "được xem": liên quan HOẶC trong phạm vi xem tất cả */
export async function visibleWhere(userId: number): Promise<Prisma.ProposalWhereInput> {
  const scope = await getProposalViewScope(userId);
  if (scope && !scope.brand) return {};
  return scope ? { OR: [relatedWhere(userId), scopeWhere(scope)] } : relatedWhere(userId);
}

export async function canViewProposal(userId: number, proposalId: number) {
  const n = await prisma.proposal.count({
    where: { AND: [{ id: proposalId }, await visibleWhere(userId)] },
  });
  return n > 0;
}
