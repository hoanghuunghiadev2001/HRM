/* eslint-disable @typescript-eslint/no-explicit-any */
// Danh sách đề xuất theo tab:
//   todo     — đang tới lượt mình ký / duyệt
//   mine     — mình đề xuất hoặc tạo hộ
//   involved — mình nằm trong danh sách ký / duyệt
//   all      — tất cả (chỉ người được Admin cấp quyền, theo chi nhánh của người đề xuất)
// Mỗi người chỉ xem đề xuất mình liên quan — kể cả Admin, trừ khi được cấp quyền xem tất cả.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { prisma } from "@/lib/prisma";
import { NextRequest, NextResponse } from "next/server";
import jwt from "jsonwebtoken";
import type { Prisma } from "../../../../../generated/prisma";
import { getProposalViewScope, scopeWhere } from "@/lib/proposal-access";

const JWT_SECRET = process.env.JWT_SECRET || "your-secret-key";
const TABS = ["todo", "mine", "involved", "all"] as const;
type Tab = (typeof TABS)[number];

const VN_OFFSET = "+07:00";
const dayStart = (ymd: string) => new Date(`${ymd}T00:00:00${VN_OFFSET}`);
const dayEnd = (ymd: string) => new Date(`${ymd}T23:59:59.999${VN_OFFSET}`);
const DAY = /^\d{4}-\d{2}-\d{2}$/;

const person = { select: { id: true, name: true, employeeCode: true } };
const listInclude = {
  files: { select: { id: true } },
  proposer: {
    select: {
      id: true,
      name: true,
      employeeCode: true,
      brand: true,
      workInfo: { select: { department: { select: { name: true } } } },
    },
  },
  createdBy: person,
  signers: { select: { level: true, status: true, signerId: true, signer: person }, orderBy: { level: "asc" as const } },
  approvers: { select: { level: true, status: true, approverId: true, approver: person }, orderBy: { level: "asc" as const } },
} satisfies Prisma.ProposalInclude;

/** Người đang tới lượt (cấp nhỏ nhất còn "pending") */
function currentStep(p: any): { step: "sign" | "approve"; people: { id: number; name: string }[] } | null {
  if (p.status === "pending_signatures") {
    const pending = p.signers.filter((s: any) => s.status === "pending");
    if (!pending.length) return null;
    const min = Math.min(...pending.map((s: any) => s.level ?? 0));
    return { step: "sign", people: pending.filter((s: any) => (s.level ?? 0) === min).map((s: any) => s.signer) };
  }
  if (p.status === "waiting_approval") {
    const pending = p.approvers.filter((a: any) => a.status === "pending");
    if (!pending.length) return null;
    const min = Math.min(...pending.map((a: any) => a.level ?? 0));
    return { step: "approve", people: pending.filter((a: any) => (a.level ?? 0) === min).map((a: any) => a.approver) };
  }
  return null;
}

export async function GET(request: NextRequest) {
  let me: { id: number; role: string };
  try {
    const token = request.cookies.get("token-hrm")?.value;
    if (!token) throw new Error();
    me = jwt.verify(token, JWT_SECRET) as typeof me;
  } catch {
    return NextResponse.json({ error: "Vui lòng đăng nhập" }, { status: 401 });
  }

  const sp = request.nextUrl.searchParams;
  const tab = (TABS as readonly string[]).includes(sp.get("tab") || "") ? (sp.get("tab") as Tab) : "todo";
  const page = Math.max(1, parseInt(sp.get("page") || "1", 10) || 1);
  const pageSize = Math.min(100, Math.max(5, parseInt(sp.get("pageSize") || "10", 10) || 10));
  const search = (sp.get("search") || "").trim();
  const status = sp.get("status");
  const proposalType = sp.get("proposalType");
  const departmentId = Number(sp.get("departmentId")) || null;
  const brand = sp.get("brand");
  const from = sp.get("createdFrom");
  const to = sp.get("createdTo");

  // ===== Bộ lọc chung =====
  const filters: Prisma.ProposalWhereInput[] = [];
  if (search) {
    const idMatch = search.replace(/^#/, "");
    filters.push({
      OR: [
        { title: { contains: search } },
        { name: { contains: search } },
        { proposer: { name: { contains: search } } },
        { proposer: { employeeCode: { contains: search } } },
        ...(/^\d+$/.test(idMatch) ? [{ id: Number(idMatch) }] : []),
      ],
    });
  }
  if (status) filters.push({ status: status as any });
  if (proposalType === "TEST_DRIVE") filters.push({ proposalType: "VEHICLE", testDrive: true });
  else if (proposalType) filters.push({ proposalType: proposalType as any });
  if (departmentId) filters.push({ proposer: { workInfo: { departmentId } } });
  if (brand === "TBD" || brand === "TMP") filters.push({ proposer: { brand } });
  if ((from && DAY.test(from)) || (to && DAY.test(to)))
    filters.push({
      createdAt: {
        ...(from && DAY.test(from) ? { gte: dayStart(from) } : {}),
        ...(to && DAY.test(to) ? { lte: dayEnd(to) } : {}),
      },
    });

  try {
    // ===== Việc đang tới lượt mình (để đếm, đánh dấu và tab "todo") =====
    const candidates = await prisma.proposal.findMany({
      where: {
        AND: filters,
        OR: [
          { status: "pending_signatures", signers: { some: { signerId: me.id, status: "pending" } } },
          { status: "waiting_approval", approvers: { some: { approverId: me.id, status: "pending" } } },
        ],
      },
      select: {
        id: true,
        status: true,
        signers: { select: { level: true, status: true, signerId: true, signer: person } },
        approvers: { select: { level: true, status: true, approverId: true, approver: person } },
      },
    });
    const myAction = new Map<number, "sign" | "approve">();
    for (const c of candidates) {
      const cur = currentStep(c);
      if (cur && cur.people.some((p) => p.id === me.id)) myAction.set(c.id, cur.step);
    }

    const scope = await getProposalViewScope(me.id);
    const tabWhere: Record<Tab, Prisma.ProposalWhereInput | null> = {
      todo: { id: { in: [...myAction.keys()] } },
      mine: { OR: [{ proposerId: me.id }, { createdById: me.id }] },
      involved: {
        OR: [{ signers: { some: { signerId: me.id } } }, { approvers: { some: { approverId: me.id } } }],
      },
      all: scope ? scopeWhere(scope) : null,
    };

    if (tab === "all" && !scope)
      return NextResponse.json(
        { error: "Bạn chưa được cấp quyền xem tất cả đề xuất" },
        { status: 403 },
      );

    const where: Prisma.ProposalWhereInput = { AND: [...filters, tabWhere[tab]!] };
    const countOf = (t: Tab) =>
      t === "todo"
        ? Promise.resolve(myAction.size)
        : tabWhere[t]
          ? prisma.proposal.count({ where: { AND: [...filters, tabWhere[t]!] } })
          : Promise.resolve(null);

    const [rows, total, cMine, cInvolved, cAll] = await Promise.all([
      prisma.proposal.findMany({
        where,
        include: listInclude,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.proposal.count({ where }),
      countOf("mine"),
      countOf("involved"),
      countOf("all"),
    ]);

    const data = rows.map((p) => {
      const cur = currentStep(p);
      const people = [...p.signers, ...p.approvers];
      return {
        id: p.id,
        name: p.name,
        title: p.title,
        description: p.description,
        status: p.status,
        proposalType: p.proposalType,
        testDrive: p.testDrive,
        createdAt: p.createdAt,
        vehicleAmount: p.vehicleAmount,
        paidAt: p.paidAt,
        fileCount: p.files.length,
        proposer: {
          id: p.proposer.id,
          name: p.proposer.name,
          employeeCode: p.proposer.employeeCode,
          brand: p.proposer.brand,
          department: p.proposer.workInfo?.department?.name ?? null,
        },
        createdBy: p.createdBy,
        progress: {
          done: people.filter((x) => x.status === "approved").length,
          total: people.length,
        },
        waiting: cur ? { step: cur.step, names: cur.people.map((x) => x.name) } : null,
        myAction: myAction.get(p.id) ?? null,
        isMine: p.proposerId === me.id || p.createdById === me.id,
      };
    });

    return NextResponse.json({
      tab,
      page,
      pageSize,
      total,
      data,
      counts: { todo: myAction.size, mine: cMine, involved: cInvolved, all: cAll },
      canViewAll: !!scope,
      scopeBrand: scope?.brand ?? null,
    });
  } catch (error) {
    console.error("❌ Lỗi khi lấy danh sách đề xuất:", error);
    return NextResponse.json({ error: "Lỗi máy chủ nội bộ" }, { status: 500 });
  }
}
