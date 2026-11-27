import { NextResponse } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { examYearOf, loadActiveYearId } from "@/lib/active-year";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

if (!supabaseUrl || !serviceRoleKey) {
  throw new Error("Missing Supabase environment variables");
}

const admin: SupabaseClient = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

export async function GET() {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 7000);
  const activeYear = await loadActiveYearId(admin);

  let result;
  try {
    // Return every published exam, including previous academic years. The
    // browser groups them by year so old results stay reachable when the
    // school moves to a new academic year.
    result = await admin
      .from("exams")
      .select("id, name, start_date, end_date")
      .eq("status", "published")
      .order("start_date", { ascending: false })
      .abortSignal(controller.signal);
  } catch {
    clearTimeout(timeout);
    return NextResponse.json({ exams: [], years: [], activeYear }, { status: 200 });
  }
  clearTimeout(timeout);

  const { data, error } = result;

  if (error) {
    return NextResponse.json({ exams: [], years: [], activeYear }, { status: 200 });
  }

  const exams = (data ?? []).map((exam) => ({
    ...exam,
    academic_year: examYearOf(exam.start_date),
  }));

  const years = Array.from(new Set(exams.map((exam) => exam.academic_year)))
    .filter((year) => /^\d{4}$/.test(year))
    .sort((a, b) => b.localeCompare(a));

  return NextResponse.json({ exams, years, activeYear });
}
