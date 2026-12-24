import { NextRequest, NextResponse } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { academicYears } from "@/lib/calendar";
import { errorMessage } from "@/lib/errors";
import {
  DEFAULT_COMPETENCY_THRESHOLDS,
  DEFAULT_DIVISION_RANGES,
  DEFAULT_GRADE_BOUNDARIES,
  type CompetencyThreshold,
  type DivisionRange,
  type GradeBoundary,
} from "@/lib/grading";
import {
  buildExamResults,
  type CombinedExamMeta,
  type CombinedMarkInput,
  type CombinedSettings,
  type CombinedStudentInput,
  type CombinedSubjectMeta,
} from "@/lib/combined-results";
import {
  examYearOf,
  loadActiveYearId,
  yearRange,
} from "@/lib/active-year";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

if (!supabaseUrl || !serviceRoleKey) {
  throw new Error("Missing Supabase environment variables");
}

export const dynamic = "force-dynamic";
export const revalidate = 0;

const admin: SupabaseClient = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

function parseJson<T>(raw: string | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function isValidYear(value: string): boolean {
  return /^\d{4}$/.test(value);
}

const PAGE_SIZE = 1000;

async function fetchAllRows<T>(
  build: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const rows: T[] = [];
  let from = 0;
  for (;;) {
    const { data, error } = await build(from, from + PAGE_SIZE - 1);
    if (error) throw new Error(error.message);
    const batch = (data ?? []) as T[];
    rows.push(...batch);
    if (batch.length < PAGE_SIZE) break;
    from += PAGE_SIZE;
  }
  return rows;
}

type AuthorizeResult = { ok: true } | { error: NextResponse };

async function authorize(request: NextRequest): Promise<AuthorizeResult> {
  const header = request.headers.get("authorization") ?? "";
  const token = header.replace(/^Bearer\s+/i, "").trim();
  if (!token) {
    return { error: NextResponse.json({ error: "Not authorized. Please sign in again." }, { status: 401 }) };
  }

  const { data: userData, error: userError } = await admin.auth.getUser(token);
  const user = userData?.user;
  if (userError || !user) {
    return { error: NextResponse.json({ error: "Your session has expired. Please sign in again." }, { status: 401 }) };
  }

  const metaRole = user.user_metadata?.role as string | undefined;
  let allowed = metaRole === "Headmaster" || metaRole === "Academic" || metaRole === "Teacher";
  if (!allowed) {
    const { data: staff } = await admin
      .from("staff")
      .select("role")
      .eq("auth_user_id", user.id)
      .maybeSingle();
    allowed = staff?.role === "Headmaster" || staff?.role === "Academic" || staff?.role === "Teacher";
  }
  if (!allowed) {
    return { error: NextResponse.json({ error: "You do not have access to this report." }, { status: 403 }) };
  }

  return { ok: true };
}

interface StreamRow {
  id: string;
  class_id: string;
  name: string;
}

/** Forms that actually have marks in a given academic year, from the historical snapshot. */
async function examsWithMarksForClass(examIds: string[], classId: string): Promise<Set<string>> {
  const rows = await fetchAllRows<{ exam_id: string }>((from, to) =>
    admin
      .from("exam_marks")
      .select("exam_id")
      .eq("class_id", classId)
      .in("exam_id", examIds)
      .order("exam_id")
      .range(from, to),
  );
  return new Set(rows.map((row) => row.exam_id));
}

async function optionsResponse(): Promise<NextResponse> {
  const activeYear = await loadActiveYearId(admin);
  const [classesRes, streamsRes, examsRes, markRows] = await Promise.all([
    admin.from("school_classes").select("id, form_level, name").order("form_level"),
    admin.from("streams").select("id, class_id, name"),
    admin.from("exams").select("id, start_date").neq("status", "draft"),
    fetchAllRows<{ exam_id: string; class_id: string }>((from, to) =>
      admin
        .from("exam_marks")
        .select("exam_id, class_id")
        .order("exam_id")
        .range(from, to),
    ),
  ]);
  if (classesRes.error || streamsRes.error || examsRes.error) {
    return NextResponse.json({ error: "Could not load forms." }, { status: 500 });
  }
  const streams = (streamsRes.data ?? []) as StreamRow[];
  const forms = (classesRes.data ?? []).map((cls) => ({
    class_id: cls.id as string,
    class_name: cls.name as string,
    form_level: cls.form_level as number,
    streams: streams
      .filter((s) => s.class_id === cls.id)
      .map((s) => ({ id: s.id, name: s.name }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  }));

  // active_year decides the default; every year with exams stays viewable.
  const yearSet = new Set<string>([activeYear, ...academicYears.map((y) => y.id)]);
  const examYearById = new Map<string, string>();
  for (const exam of examsRes.data ?? []) {
    const year = examYearOf(exam.start_date as string | null);
    if (isValidYear(year)) yearSet.add(year);
    examYearById.set(exam.id as string, year);
  }
  const years = [...yearSet]
    .filter((year) => isValidYear(year))
    .sort((a, b) => b.localeCompare(a))
    .map((year) => ({ id: year, label: year }));

  const formsByYear: Record<string, string[]> = {};
  for (const row of markRows) {
    const year = examYearById.get(row.exam_id);
    if (!year || !row.class_id) continue;
    const list = formsByYear[year] ?? [];
    if (!list.includes(row.class_id)) list.push(row.class_id);
    formsByYear[year] = list;
  }

  return NextResponse.json({ years, activeYear, forms, formsByYear });
}

async function examsResponse(url: URL): Promise<NextResponse> {
  const year = url.searchParams.get("year")?.trim() ?? "";
  const classId = url.searchParams.get("classId")?.trim() ?? "";
  if (!isValidYear(year) || !classId) {
    return NextResponse.json({ error: "Select an academic year and a form first." }, { status: 400 });
  }
  const { start, end } = yearRange(year);

  const { data, error } = await admin
    .from("exams")
    .select("id, name, start_date, status")
    .neq("status", "draft")
    .gte("start_date", start)
    .lt("start_date", end)
    .order("start_date", { ascending: true });
  if (error) {
    return NextResponse.json({ error: "Could not load exams." }, { status: 500 });
  }
  const yearExams = (data ?? []).map((row) => ({
    id: row.id as string,
    name: row.name as string,
    start_date: row.start_date as string,
  }));
  if (yearExams.length === 0) return NextResponse.json({ exams: [] });

  const withMarks = await examsWithMarksForClass(yearExams.map((exam) => exam.id), classId);
  return NextResponse.json({ exams: yearExams.filter((exam) => withMarks.has(exam.id)) });
}

interface RawStudent {
  id: string;
  first_name: string;
  middle_name: string | null;
  last_name: string;
  gender: string;
  stream_id: string | null;
}

async function fetchYearExams(year: string): Promise<{ id: string; name: string; start_date: string }[]> {
  const { start, end } = yearRange(year);
  const { data, error } = await admin
    .from("exams")
    .select("id, name, start_date")
    .neq("status", "draft")
    .gte("start_date", start)
    .lt("start_date", end)
    .order("start_date", { ascending: true });
  if (error) throw error;
  return (data ?? []).map((row) => ({
    id: row.id as string,
    name: row.name as string,
    start_date: row.start_date as string,
  }));
}

async function fetchStudentsByIds(studentIds: string[]): Promise<RawStudent[]> {
  const rows: RawStudent[] = [];
  for (let i = 0; i < studentIds.length; i += 100) {
    const batch = studentIds.slice(i, i + 100);
    const { data, error } = await admin
      .from("students")
      .select("id, first_name, middle_name, last_name, gender, stream_id")
      .in("id", batch);
    if (error) throw error;
    rows.push(...((data ?? []) as RawStudent[]));
  }
  return rows;
}

async function fetchStreamNames(): Promise<Map<string, string>> {
  const { data } = await admin.from("streams").select("id, name");
  return new Map((data ?? []).map((row) => [row.id as string, row.name as string]));
}

async function studentsResponse(url: URL): Promise<NextResponse> {
  const year = url.searchParams.get("year")?.trim() ?? "";
  const classId = url.searchParams.get("classId")?.trim() ?? "";
  const streamId = url.searchParams.get("streamId")?.trim() ?? "";
  if (!isValidYear(year) || !classId) {
    return NextResponse.json({ error: "Select an academic year and a form first." }, { status: 400 });
  }

  try {
    const yearExams = await fetchYearExams(year);
    if (yearExams.length === 0) return NextResponse.json({ students: [] });
    const examIds = yearExams.map((exam) => exam.id);

    // Historical roster comes from exam_marks.class_id and exam_marks.stream_id,
    // never the student's current class/stream assignment.
    const markRows = await fetchAllRows<{ student_id: string; stream_id: string | null }>((from, to) =>
      admin
        .from("exam_marks")
        .select("student_id, stream_id")
        .eq("class_id", classId)
        .in("exam_id", examIds)
        .order("student_id")
        .range(from, to),
    );
    const historicalStream = new Map<string, string | null>();
    for (const mark of markRows) {
      if (mark.stream_id && !historicalStream.has(mark.student_id)) {
        historicalStream.set(mark.student_id, mark.stream_id);
      }
    }
    const studentIds = [...new Set(markRows.map((mark) => mark.student_id))]
      .filter((id) => !streamId || historicalStream.get(id) === streamId);
    if (studentIds.length === 0) return NextResponse.json({ students: [] });

    const [rawStudents, streamNames] = await Promise.all([
      fetchStudentsByIds(studentIds),
      fetchStreamNames(),
    ]);
    const byId = new Map(rawStudents.map((raw) => [raw.id, raw]));
    const students = studentIds
      .map((id) => byId.get(id))
      .filter((raw): raw is RawStudent => Boolean(raw))
      .sort((a, b) => `${a.first_name} ${a.last_name}`.localeCompare(`${b.first_name} ${b.last_name}`))
      .map((raw) => {
        const markStreamId = historicalStream.get(raw.id) ?? raw.stream_id;
        return {
          id: raw.id,
          name: `${raw.first_name}${raw.middle_name ? ` ${raw.middle_name}` : ""} ${raw.last_name}`.trim(),
          stream_id: markStreamId,
          stream_name: (markStreamId && streamNames.get(markStreamId)) || "—",
        };
      });
    return NextResponse.json({ students });
  } catch {
    return NextResponse.json({ error: "Could not load students." }, { status: 500 });
  }
}

interface RawMark {
  exam_id: string;
  student_id: string;
  subject_id: string;
  theory_score: number | null;
  practical_score: number | null;
  is_absent: boolean | null;
}

async function reportResponse(url: URL): Promise<NextResponse> {
  const year = url.searchParams.get("year")?.trim() ?? "";
  const classId = url.searchParams.get("classId")?.trim() ?? "";
  const examIds = (url.searchParams.get("examIds") ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
  const studentIds = (url.searchParams.get("studentIds") ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);

  if (!isValidYear(year) || !classId) {
    return NextResponse.json({ error: "Select an academic year and a form." }, { status: 400 });
  }
  // active_year only sets the default; past years remain fully inspectable.
  if (examIds.length === 0) {
    return NextResponse.json({ error: "Select at least one exam." }, { status: 400 });
  }
  if (studentIds.length === 0) {
    return NextResponse.json({ error: "Select at least one student." }, { status: 400 });
  }

  const [settingsRes, classRes, examsRes] = await Promise.all([
    admin
      .from("academic_settings")
      .select("key, value")
      .in("key", ["grade_boundaries", "division_ranges", "competency_thresholds"]),
    admin.from("school_classes").select("id, name, form_level").eq("id", classId).maybeSingle(),
    admin.from("exams").select("id, name, start_date").in("id", examIds).order("start_date", { ascending: true }),
  ]);

  if (settingsRes.error || examsRes.error) {
    return NextResponse.json({ error: "Could not load results." }, { status: 500 });
  }

  const exams: CombinedExamMeta[] = (examsRes.data ?? [])
    .filter((exam) => exam.start_date && examYearOf(exam.start_date) === year)
    .map((exam) => ({ id: exam.id as string, name: exam.name as string, start_date: exam.start_date as string }));
  if (exams.length !== examIds.length || exams.length === 0) {
    return NextResponse.json({ error: "No results found for the selected year." }, { status: 400 });
  }

  let studentsData: RawStudent[];
  let marksData: (RawMark & { stream_id: string | null })[];
  let streamNames: Map<string, string>;
  try {
    const withMarks = await examsWithMarksForClass(examIds, classId);
    if (examIds.some((id) => !withMarks.has(id))) {
      return NextResponse.json({ error: "One of the selected exams has no results for this form." }, { status: 400 });
    }
    marksData = await fetchAllRows<RawMark & { stream_id: string | null }>((from, to) =>
      admin
        .from("exam_marks")
        .select("exam_id, student_id, stream_id, subject_id, theory_score, practical_score, is_absent")
        .eq("class_id", classId)
        .in("exam_id", examIds)
        .order("student_id")
        .range(from, to),
    );
    const historicalStream = new Map<string, string | null>();
    for (const mark of marksData) {
      if (mark.stream_id && !historicalStream.has(mark.student_id)) {
        historicalStream.set(mark.student_id, mark.stream_id);
      }
    }
    const markStudentIds = [...new Set(marksData.map((mark) => mark.student_id))];
    studentsData = await fetchStudentsByIds(markStudentIds);
    streamNames = await fetchStreamNames();
    for (const raw of studentsData) {
      raw.stream_id = historicalStream.get(raw.id) ?? raw.stream_id;
    }
  } catch {
    return NextResponse.json({ error: "Could not load results." }, { status: 500 });
  }

  const settingsMap = new Map<string, string>();
  for (const row of settingsRes.data ?? []) settingsMap.set(row.key as string, row.value as string);

  const settings: CombinedSettings = {
    gradeBoundaries: parseJson<GradeBoundary[]>(settingsMap.get("grade_boundaries"), DEFAULT_GRADE_BOUNDARIES),
    divisionRanges: parseJson<DivisionRange[]>(settingsMap.get("division_ranges"), DEFAULT_DIVISION_RANGES),
    competencyThresholds: parseJson<CompetencyThreshold[]>(settingsMap.get("competency_thresholds"), DEFAULT_COMPETENCY_THRESHOLDS),
  };

  const students: CombinedStudentInput[] = studentsData.map((raw) => ({
    student_id: raw.id,
    first_name: raw.first_name,
    middle_name: raw.middle_name,
    last_name: raw.last_name,
    gender: raw.gender,
    stream_id: raw.stream_id,
    stream_name: (raw.stream_id && streamNames.get(raw.stream_id)) || "—",
  }));

  const allowedStudentIds = new Set(students.map((student) => student.student_id));
  const marks: CombinedMarkInput[] = marksData
    .filter((mark) => allowedStudentIds.has(mark.student_id))
    .map((mark) => ({
      exam_id: mark.exam_id,
      student_id: mark.student_id,
      subject_id: mark.subject_id,
      theory: mark.theory_score,
      practical: mark.practical_score,
      is_absent: mark.is_absent ?? false,
    }));

  const subjectIds = [...new Set(marks.map((mark) => mark.subject_id))];
  const { data: subjectsData, error: subjectsError } = subjectIds.length
    ? await admin.from("subjects").select("id, code, name, has_practical").in("id", subjectIds)
    : { data: [], error: null };
  if (subjectsError) {
    return NextResponse.json({ error: "Could not load results." }, { status: 500 });
  }

  const subjectMetas: CombinedSubjectMeta[] = (subjectsData ?? []).map((row) => ({
    id: row.id as string,
    code: row.code as string,
    name: row.name as string,
    has_practical: row.has_practical as boolean,
  }));

  const reports = buildExamResults({
    students,
    subjects: subjectMetas,
    marks,
    exams,
    settings,
    selectedStudentIds: studentIds,
  });

  return NextResponse.json({
    className: (classRes.data?.name as string | undefined) ?? "—",
    formLevel: (classRes.data?.form_level as number | undefined) ?? null,
    year,
    exams,
    reports,
    generatedAt: new Date().toISOString(),
  });
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const auth = await authorize(request);
  if ("error" in auth) return auth.error;

  const url = new URL(request.url);
  const action = url.searchParams.get("action") ?? "options";

  try {
    if (action === "options") return await optionsResponse();
    if (action === "exams") return await examsResponse(url);
    if (action === "students") return await studentsResponse(url);
    if (action === "report") return await reportResponse(url);
    return NextResponse.json({ error: "Invalid action." }, { status: 400 });
  } catch (error) {
    const message = errorMessage(error, "Unknown error.");
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
