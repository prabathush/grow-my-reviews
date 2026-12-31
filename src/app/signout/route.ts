import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  await (await db()).auth.signOut({ scope: "local" });
  return NextResponse.redirect(new URL("/login", request.url));
}
