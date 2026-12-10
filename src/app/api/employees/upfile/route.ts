import { importEmployees } from "@/lib/action";
import { type NextRequest, NextResponse } from "next/server";
import { requireUser, isAdmin } from "@/lib/api-auth";

export async function POST(request: NextRequest) {
  const guard = requireUser(request, isAdmin);
  if (guard instanceof Response) return guard;

  try {
    const formData = await request.formData();
    const result = await importEmployees(formData);

    return NextResponse.json(result);
  } catch (error) {
    console.error("API error:", error);
    return NextResponse.json(
      {
        error: "Failed to import employees",
        message: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 }
    );
  }
}
