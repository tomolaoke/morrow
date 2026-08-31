/**
 * Signs the current session out server-side, so the auth cookies are
 * reliably cleared even if the client-side call is interrupted.
 */

import { NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export async function POST(request: Request): Promise<Response> {
  const supabase = await getSupabaseServerClient();
  await supabase?.auth.signOut();
  return NextResponse.redirect(new URL("/", request.url));
}
