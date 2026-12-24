import { NextRequest, NextResponse } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { examYearOf, loadActiveYearId } from "@/lib/active-year";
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
  MIN_EXAMS_PER_SUBJECT,
  buildYearlyReport,
  type YearlyEnrollmentInput,
  type YearlyMarkInput,
  type YearlyStudentInput,
  type YearlySubjectMeta,
  type YearlySettings,
} from "@/lib/yearly-results";
import { isUuid, requireStreamTeacher } from "@/lib/stream-teacher-server";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

if (!supabaseUrl || !serviceRoleKey) {
  throw new Error("Missing Supabase environment variables");
}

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

// PostgREST caps a single response at 1000 rows by default, so anything that
// can exceed that (marks, enrollment) must be read page by page.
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

interface ExamMeta {
  id: string;
  name: string;
  start_date: string;
}

/** Non-draft exams belonging to a given academic year (from their start date). */
async function fetchExamsInYear(year: string, examIds?: string[]): Promise<ExamMeta[]> {
  let query = admin
    .from("exams")
    .select("id, name, start_date")
    .neq("status", "draft")
    .gte("start_date", `${year}-01-01`)
    .lt("start_date", `${Number(year) + 1}-01-01`)
    .order("start_date", { ascending: true });
  if (examIds) query = query.in("id", examIds);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []) as ExamMeta[];
}

/**
 * Exams that actually have marks for the historical class. `exam_marks.class_id`
 * captures the form the cohort was in at the time of the exam, so 2026 Form I
 * results stay attached to Form I even after students move to Form II/IV.
 */
async function examsWithMarksForClass(examIds: string[], classId: string): Promise<Set<string>> {
  if (examIds.length === 0) return new Set();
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

type AuthorizeResult = { ok: true; role: string } | { error: NextResponse };

interface StreamScope {
  classId: string;
  streamId: string;
  year: string;
}

type ScopeResult = { scope: StreamScope | null } | { error: NextResponse };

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
  let role = metaRole;
  const isAllowed = (value: string | undefined): value is "Headmaster" | "Academic" | "Teacher" =>
    value === "Headmaster" || value === "Academic" || value === "Teacher";
  if (!isAllowed(role)) {
    const { data: staff } = await admin
      .from("staff")
      .select("role")
      .eq("auth_user_id", user.id)
      .maybeSingle();
    role = (staff?.role as string | undefined) ?? undefined;
  }
  if (!isAllowed(role)) {
    return { error: NextResponse.json({ error: "You do not have access to yearly results." }, { status: 403 }) };
  }

  return { ok: true, role };
}

async function resolveScope(request: NextRequest, url: URL, role: string): Promise<ScopeResult> {
  if (role !== "Teacher") return { scope: null };

  const streamId = url.searchParams.get("streamId")?.trim() ?? "";
  const year = url.searchParams.get("year")?.trim() ?? "";
  const classId = url.searchParams.get("classId")?.trim() ?? "";
  if (!isUuid(streamId) || !isValidYear(year)) {
    return {
      error: NextResponse.json(
        { error: "Stream teachers must select their assigned stream and academic year." },
        { status: 400 },
      ),
    };
  }

  const access = await requireStreamTeacher(request, streamId, year);
  if (!access.ok) return { error: access.response };
  if (classId && classId !== access.assignment.class_id) {
    return { error: NextResponse.json({ error: "You are not assigned to this class." }, { status: 403 }) };
  }

  return { scope: { classId: access.assignment.class_id, streamId, year } };
}

interface StreamRow {
  id: string;
  class_id: string;
  name: string;
}

async function optionsResponse(scope: StreamScope | null): Promise<NextResponse> {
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
  const forms = (classesRes.data ?? [])
    .filter((cls) => !scope || cls.id === scope.classId)
    .map((cls) => ({
      class_id: cls.id as string,
      class_name: cls.name as string,
      form_level: cls.form_level as number,
      streams: streams
        .filter((s) => s.class_id === cls.id && (!scope || s.id === scope.streamId))
        .map((s) => ({ id: s.id, name: s.name }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    }));

  // Every year with exams (plus the active year) can be inspected historically.
  // active_year only decides the default; it never blocks past results.
  const yearSet = new Set<string>([activeYear]);
  for (const exam of examsRes.data ?? []) {
    const year = examYearOf(exam.start_date as string | null);
    if (isValidYear(year)) yearSet.add(year);
  }
  const years = [...yearSet]
    .filter((year) => !scope || year === scope.year)
    .sort((a, b) => b.localeCompare(a))
    .map((year) => ({ id: year, label: year }));

  const examYearById = new Map<string, string>();
  for (const exam of examsRes.data ?? []) {
    examYearById.set(exam.id as string, examYearOf(exam.start_date as string | null));
  }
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

async function examsResponse(url: URL, scope: StreamScope | null): Promise<NextResponse> {
  const year = url.searchParams.get("year")?.trim() ?? "";
  const requestedClassId = url.searchParams.get("classId")?.trim() ?? "";
  if (scope && requestedClassId && requestedClassId !== scope.classId) {
    return NextResponse.json({ error: "You are not assigned to this class." }, { status: 403 });
  }
  const classId = scope?.classId ?? requestedClassId;
  if (!isValidYear(year) || !classId) {
    return NextResponse.json({ error: "Select an academic year and a form first." }, { status: 400 });
  }

  let yearExams: ExamMeta[];
  let withMarks: Set<string>;
  try {
    yearExams = await fetchExamsInYear(year);
    withMarks = await examsWithMarksForClass(yearExams.map((exam) => exam.id), classId);
  } catch {
    return NextResponse.json({ error: "Could not load exams." }, { status: 500 });
  }

  return NextResponse.json({
    exams: yearExams
      .filter((exam) => withMarks.has(exam.id))
      .map((exam) => ({ id: exam.id, name: exam.name, start_date: exam.start_date })),
  });
}

interface RawMark {
  exam_id: string;
  student_id: string;
  class_id: string;
  stream_id: string | null;
  subject_id: string;
  theory_score: number | null;
  practical_score: number | null;
  is_absent: boolean | null;
}

interface RawStudent {
  id: string;
  first_name: string;
  middle_name: string | null;
  last_name: string;
  gender: string;
}

async function fetchStudentsByIds(studentIds: string[]): Promise<RawStudent[]> {
  const rows: RawStudent[] = [];
  for (let i = 0; i < studentIds.length; i += 100) {
    const batch = studentIds.slice(i, i + 100);
    const { data, error } = await admin
      .from("students")
      .select("id, first_name, middle_name, last_name, gender")
      .in("id", batch);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? [] as unknown as RawStudent[]));
  }
  return rows;
}

async function reportResponse(url: URL, scope: StreamScope | null): Promise<NextResponse> {
  const year = url.searchParams.get("year")?.trim() ?? "";
  const requestedClassId = url.searchParams.get("classId")?.trim() ?? "";
  const requestedStreamId = url.searchParams.get("streamId")?.trim() ?? "";
  if (scope && requestedClassId && requestedClassId !== scope.classId) {
    return NextResponse.json({ error: "You are not assigned to this class." }, { status: 403 });
  }
  if (scope && requestedStreamId && requestedStreamId !== scope.streamId) {
    return NextResponse.json({ error: "You are not assigned to this stream." }, { status: 403 });
  }
  const classId = scope?.classId ?? requestedClassId;
  const streamId = scope?.streamId ?? requestedStreamId;
  const examIds = (url.searchParams.get("examIds") ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);

  if (!isValidYear(year) || !classId || examIds.length === 0) {
    return NextResponse.json({ error: "Select an academic year, a form and at least one exam." }, { status: 400 });
  }

  const includeLeft = url.searchParams.get("includeLeft") === "true";
  const confirmLowExams = url.searchParams.get("confirmLowExams") === "true";
  if (examIds.length < MIN_EXAMS_PER_SUBJECT && !confirmLowExams) {
    return NextResponse.json(
      {
        error: `You selected fewer than ${MIN_EXAMS_PER_SUBJECT} exams. Ranking is disabled to protect accuracy — confirm the selection to continue with an unranked report.`,
      },
      { status: 400 },
    );
  }

  const [settingsRes, classRes, streamsRes] = await Promise.all([
    admin
      .from("academic_settings")
      .select("key, value")
      .in("key", ["grade_boundaries", "division_ranges", "competency_thresholds"]),
    admin.from("school_classes").select("id, name, form_level").eq("id", classId).maybeSingle(),
    admin.from("streams").select("id, name"),
  ]);
  if (settingsRes.error || streamsRes.error) {
    return NextResponse.json({ error: "Could not load results." }, { status: 500 });
  }

  let exams: ExamMeta[];
  let marksData: RawMark[];
  let studentsData: RawStudent[];
  try {
    exams = await fetchExamsInYear(year, examIds);
    if (exams.length !== examIds.length || exams.length === 0) {
      return NextResponse.json({ error: "No results found for the selected year." }, { status: 400 });
    }
    const withMarks = await examsWithMarksForClass(examIds, classId);
    if (examIds.some((id) => !withMarks.has(id))) {
      return NextResponse.json({ error: "One of the selected exams has no results for this form." }, { status: 400 });
    }
    marksData = await fetchAllRows<RawMark>((from, to) =>
      admin
        .from("exam_marks")
        .select("exam_id, student_id, class_id, stream_id, subject_id, theory_score, practical_score, is_absent")
        .eq("class_id", classId)
        .in("exam_id", examIds)
        .order("student_id")
        .range(from, to),
    );
    const studentIds = [...new Set(marksData.map((mark) => mark.student_id))];
    studentsData = await fetchStudentsByIds(studentIds);
  } catch {
    return NextResponse.json({ error: "Could not load results." }, { status: 500 });
  }

  const streamNames = new Map<string, string>();
  for (const row of streamsRes.data ?? []) streamNames.set(row.id as string, row.name as string);

  // The historical stream comes from exam_marks, not the student's current
  // stream assignment, so a Form I record stays General/Vocational as sat.
  const historicalStream = new Map<string, string | null>();
  for (const mark of marksData) {
    if (mark.stream_id && !historicalStream.has(mark.student_id)) {
      historicalStream.set(mark.student_id, mark.stream_id);
    }
  }

  const settingsMap = new Map<string, string>();
  for (const row of settingsRes.data ?? []) settingsMap.set(row.key as string, row.value as string);

  const settings: YearlySettings = {
    gradeBoundaries: parseJson<GradeBoundary[]>(settingsMap.get("grade_boundaries"), DEFAULT_GRADE_BOUNDARIES),
    divisionRanges: parseJson<DivisionRange[]>(settingsMap.get("division_ranges"), DEFAULT_DIVISION_RANGES),
    competencyThresholds: parseJson<CompetencyThreshold[]>(settingsMap.get("competency_thresholds"), DEFAULT_COMPETENCY_THRESHOLDS),
  };

  const students: YearlyStudentInput[] = studentsData
    .filter((raw) => !streamId || historicalStream.get(raw.id) === streamId)
    .map((raw) => {
      const markStreamId = historicalStream.get(raw.id) ?? null;
      return {
        student_id: raw.id,
        first_name: raw.first_name,
        middle_name: raw.middle_name,
        last_name: raw.last_name,
        gender: raw.gender,
        stream_id: markStreamId,
        stream_name: (markStreamId ? streamNames.get(markStreamId) : null) ?? "—",
      };
    });

  const allowedStudentIds = new Set(students.map((student) => student.student_id));
  const marks = marksData.filter((mark) => allowedStudentIds.has(mark.student_id));

  const marksInput: YearlyMarkInput[] = marks.map((mark) => ({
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

  const subjectMetas: YearlySubjectMeta[] = (subjectsData ?? []).map((row) => ({
    id: row.id as string,
    code: row.code as string,
    name: row.name as string,
    has_practical: row.has_practical as boolean,
  }));

  let enrollmentData: { student_id: string; subject_id: string }[] = [];
  if (subjectIds.length) {
    try {
      enrollmentData = await fetchAllRows<{ student_id: string; subject_id: string }>((from, to) =>
        admin
          .from("student_subjects")
          .select("student_id, subject_id")
          .eq("academic_year", year)
          .in("subject_id", subjectIds)
          .order("student_id")
          .range(from, to),
      );
    } catch {
      return NextResponse.json({ error: "Could not load results." }, { status: 500 });
    }
  }
  const enrollment: YearlyEnrollmentInput[] = enrollmentData
    .filter((row) => allowedStudentIds.has(row.student_id))
    .map((row) => ({
      student_id: row.student_id,
      subject_id: row.subject_id,
      academic_year: null,
    }));

  // Fewer than the minimum exams is only ranked when the caller explicitly
  // confirmed it; the effective threshold then drops to the number selected.
  const minExamsOverride = examIds.length < MIN_EXAMS_PER_SUBJECT ? examIds.length : null;

  const report = buildYearlyReport({
    students,
    subjects: subjectMetas,
    marks: marksInput,
    enrollment,
    exams,
    settings,
    year,
    includeLeft,
    minExamsOverride,
  });

  return NextResponse.json({
    className: (classRes.data?.name as string | undefined) ?? "—",
    formLevel: (classRes.data?.form_level as number | undefined) ?? null,
    year,
    exams,
    report,
    generatedAt: new Date().toISOString(),
  });
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const auth = await authorize(request);
  if ("error" in auth) return auth.error;

  const url = new URL(request.url);
  const action = url.searchParams.get("action") ?? "options";

  try {
    const scoped = await resolveScope(request, url, auth.role);
    if ("error" in scoped) return scoped.error;

    if (action === "options") return await optionsResponse(scoped.scope);
    if (action === "exams") return await examsResponse(url, scoped.scope);
    if (action === "report") return await reportResponse(url, scoped.scope);
    return NextResponse.json({ error: "Invalid action." }, { status: 400 });
  } catch (error) {
    const message = errorMessage(error, "Unknown error.");
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
