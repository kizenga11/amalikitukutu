import { supabase } from "./supabase";
import {
  computeSubjectScore,
  DEFAULT_DIVISION_RANGES,
  DEFAULT_GRADE_BOUNDARIES,
  DEFAULT_COMPETENCY_THRESHOLDS,
  type GradeBoundary,
  type DivisionRange,
  type CompetencyThreshold,
  type GradingSettings,
} from "./grading";
import {
  DEFAULT_WHATSAPP_LINKS,
  PARENTS_WHATSAPP_GROUP_KEY,
  RESULTS_WHATSAPP_LINK_KEY,
  type WhatsappLinks,
} from "./whatsapp-links";
import {
  examYearOf,
  loadActiveYearId,
  studentsForExamYearFilter,
} from "./active-year";

export { DEFAULT_WHATSAPP_LINKS } from "./whatsapp-links";
export type { WhatsappLinks } from "./whatsapp-links";

export type AttendancePoint = { label: string; value: number };

export type DashboardData = {
  totalStudents: number;
  teachingStaff: number;
  activeClasses: number;
  totalSubjects: number;
  avgPerformance: number;
  attendance: AttendancePoint[];
  genderDistribution: { label: string; value: number }[];
  performanceTrend: { label: string; value: number }[];
  subjectPerformance: { subject: string; class: string; score: number; up: boolean }[];
};

// ---------------------------------------------------------------
// Academic calendar / settings
// ---------------------------------------------------------------
export interface AcademicSettings {
  activeYearId: string;
  activeTerm: 1 | 2;
}

export async function fetchAcademicSettings(): Promise<AcademicSettings | null> {
  const { data, error } = await supabase.from("academic_settings").select("key, value");
  if (error) throw error;
  const settings = (data ?? []).reduce<Record<string, string>>((acc, row) => {
    acc[row.key] = row.value;
    return acc;
  }, {});
  if (!settings.active_year || !settings.active_term) return null;
  const term = Number(settings.active_term);
  if (term !== 1 && term !== 2) return null;
  return { activeYearId: settings.active_year, activeTerm: term };
}

export async function saveAcademicSettings(settings: AcademicSettings): Promise<void> {
  const rows = [
    { key: "active_year", value: settings.activeYearId },
    { key: "active_term", value: String(settings.activeTerm) },
  ];
  for (const row of rows) {
    const { error } = await supabase
      .from("academic_settings")
      .upsert(row, { onConflict: "key" });
    if (error) throw error;
  }
}

// ---------------------------------------------------------------
// Shared row types for DB-backed modules
// ---------------------------------------------------------------
export interface DbStream {
  id: string;
  class_id: string;
  name: string;
}

export interface DbClassRow {
  id: string;
  form_level: 1 | 2 | 3 | 4;
  name: string;
  streams: DbStream[];
}

export interface DbSubjectRow {
  id: string;
  code: string;
  name: string;
  subject_type: "Compulsory" | "Optional";
  has_practical: boolean;
  stream: "General" | "Vocational" | "Both";
}

// ---------------------------------------------------------------
// Classes + Streams
// ---------------------------------------------------------------
export async function fetchClassesWithStreams(): Promise<DbClassRow[]> {
  const { data: classes, error: classesError } = await supabase
    .from("school_classes")
    .select("id, form_level, name")
    .order("form_level");
  if (classesError) throw classesError;

  const { data: streams, error: streamsError } = await supabase.from("streams").select("id, class_id, name");
  if (streamsError) throw streamsError;

  return (classes ?? []).map((cls) => ({
    id: cls.id,
    form_level: cls.form_level as 1 | 2 | 3 | 4,
    name: cls.name,
    streams: (streams ?? []).filter((s) => s.class_id === cls.id).map((s) => ({ id: s.id, class_id: s.class_id, name: s.name })),
  }));
}

export async function insertStream(classId: string, name: string): Promise<DbStream> {
  const { data, error } = await supabase.from("streams").insert({ class_id: classId, name }).select().single();
  if (error) throw error;
  return data;
}

export async function updateStream(streamId: string, name: string): Promise<void> {
  const { error } = await supabase.from("streams").update({ name }).eq("id", streamId);
  if (error) throw error;
}

export async function deleteStream(streamId: string): Promise<void> {
  const { error } = await supabase.from("streams").delete().eq("id", streamId);
  if (error) throw error;
}

// ---------------------------------------------------------------
// Subjects
// ---------------------------------------------------------------
export async function fetchSubjects(): Promise<DbSubjectRow[]> {
  const { data, error } = await supabase
    .from("subjects")
    .select("id, code, name, subject_type, has_practical, stream")
    .order("name");
  if (error) throw error;
  return (data ?? []).map((row) => ({
    id: row.id,
    code: row.code,
    name: row.name,
    subject_type: row.subject_type as DbSubjectRow["subject_type"],
    has_practical: row.has_practical,
    stream: row.stream as DbSubjectRow["stream"],
  }));
}

export async function insertSubject(row: Omit<DbSubjectRow, "id">): Promise<DbSubjectRow> {
  const { data, error } = await supabase.from("subjects").insert(row).select().single();
  if (error) throw error;
  return data;
}

export async function updateSubject(id: string, patch: Partial<Omit<DbSubjectRow, "id">>): Promise<void> {
  const { error } = await supabase.from("subjects").update(patch).eq("id", id);
  if (error) throw error;
}

export async function deleteSubjectRow(id: string): Promise<void> {
  const { error } = await supabase.from("subjects").delete().eq("id", id);
  if (error) throw error;
}

// ---------------------------------------------------------------
// Dashboard queries
// ---------------------------------------------------------------
async function count(table: string): Promise<number> {
  const { count, error } = await supabase.from(table).select("id", { count: "exact", head: true });
  if (error) throw error;
  return count ?? 0;
}

function average(values: number[]): number {
  if (values.length === 0) return 0;
  return Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10;
}

async function countWhere(table: string, column: string, value: string): Promise<number> {
  const { count, error } = await supabase
    .from(table)
    .select("id", { count: "exact", head: true })
    .eq(column, value);
  if (error) throw error;
  return count ?? 0;
}

async function fetchAllRows<T>(
  build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<T[]> {
  const PAGE = 1000;
  const rows: T[] = [];
  let from = 0;
  for (;;) {
    const { data, error } = await build(from, from + PAGE - 1);
    if (error) throw error;
    const batch = data ?? [];
    rows.push(...batch);
    if (batch.length < PAGE) break;
    from += PAGE;
  }
  return rows;
}

interface DashboardMarkRow {
  exam_id: string;
  class_id: string;
  subject_id: string;
  theory_score: number | null;
  practical_score: number | null;
  is_absent: boolean;
}

function termOfDate(date: string): 1 | 2 {
  const month = Number(date.slice(5, 7));
  return month >= 7 ? 2 : 1;
}

export async function fetchDashboardData(yearId: string, term: number): Promise<DashboardData> {
  const yearStart = `${yearId}-01-01`;
  const yearEnd = `${Number(yearId) + 1}-01-01`;

  const [totalStudents, teachingStaff, activeClasses, totalSubjects] = await Promise.all([
    countWhere("students", "status", "Active"),
    countWhere("staff", "role", "Teacher"),
    count("school_classes"),
    count("subjects"),
  ]);

  // ---- Live source data: exams of the year, their marks, subjects, classes ----
  const [examResult, subjectResult, classResult, maleResult, femaleResult] = await Promise.all([
    supabase.from("exams").select("id, name, start_date").gte("start_date", yearStart).lt("start_date", yearEnd),
    supabase.from("subjects").select("id, name"),
    supabase.from("school_classes").select("id, name"),
    supabase.from("students").select("id", { count: "exact", head: true }).eq("gender", "Male").eq("status", "Active"),
    supabase.from("students").select("id", { count: "exact", head: true }).eq("gender", "Female").eq("status", "Active"),
  ]);
  if (examResult.error) throw examResult.error;
  if (subjectResult.error) throw subjectResult.error;
  if (classResult.error) throw classResult.error;
  if (maleResult.error) throw maleResult.error;
  if (femaleResult.error) throw femaleResult.error;

  const exams = (examResult.data ?? []) as { id: string; name: string; start_date: string }[];
  const examIds = exams.map((exam) => exam.id);
  const examTermById = new Map(exams.map((exam) => [exam.id, termOfDate(exam.start_date)]));
  const subjectNameById = new Map((subjectResult.data ?? []).map((s) => [s.id, s.name]));
  const classNameById = new Map((classResult.data ?? []).map((c) => [c.id, c.name]));

  const marks = examIds.length
    ? await fetchAllRows<DashboardMarkRow>((from, to) =>
        supabase
          .from("exam_marks")
          .select("exam_id, class_id, subject_id, theory_score, practical_score, is_absent")
          .in("exam_id", examIds)
          .range(from, to),
      )
    : [];

  // ---- Gender distribution ----
  const genderCounts = { Male: maleResult.count ?? 0, Female: femaleResult.count ?? 0 };
  const genderTotal = genderCounts.Male + genderCounts.Female;
  const genderDistribution = [
    { label: "Boys", value: genderTotal ? Math.round((genderCounts.Male / genderTotal) * 100) : 0 },
    { label: "Girls", value: genderTotal ? Math.round((genderCounts.Female / genderTotal) * 100) : 0 },
  ];

  // ---- Aggregate marks into performance + attendance metrics ----
  const termScores: Record<number, number[]> = { 1: [], 2: [] };
  const periodScores: number[] = [];
  const subjectAgg = new Map<string, { scores: number[]; prevScores: number[]; classes: Map<string, number> }>();
  const classSittings = new Map<string, { present: number; total: number }>();

  const prevTerm = term === 1 ? 2 : 1;
  const hasPreviousTerm = term !== 1;

  for (const mark of marks) {
    const markTerm = examTermById.get(mark.exam_id);
    if (!markTerm) continue;

    const sitting = classSittings.get(mark.class_id) ?? { present: 0, total: 0 };
    sitting.total += 1;
    if (!mark.is_absent) sitting.present += 1;
    classSittings.set(mark.class_id, sitting);

    const score = computeSubjectScore(mark.theory_score, mark.practical_score, mark.is_absent);
    if (score === null) continue;

    termScores[markTerm].push(score);

    const agg =
      subjectAgg.get(mark.subject_id) ??
      { scores: [] as number[], prevScores: [] as number[], classes: new Map<string, number>() };
    if (markTerm === term) {
      periodScores.push(score);
      agg.scores.push(score);
      agg.classes.set(mark.class_id, (agg.classes.get(mark.class_id) ?? 0) + 1);
    } else if (hasPreviousTerm && markTerm === prevTerm) {
      agg.prevScores.push(score);
    }
    subjectAgg.set(mark.subject_id, agg);
  }

  const avgPerformance = average(periodScores);

  const performanceTrend = [1, 2].map((t) => ({ label: `Term ${t}`, value: average(termScores[t]) }));

  const subjectPerformance = Array.from(subjectAgg.entries())
    .filter(([, agg]) => agg.scores.length > 0)
    .map(([subjectId, agg]) => {
      const current = average(agg.scores);
      const prev = average(agg.prevScores);
      const topClass = [...agg.classes.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
      const classLabel = agg.classes.size > 1 ? `${agg.classes.size} classes` : classNameById.get(topClass ?? "") ?? "—";
      return {
        subject: subjectNameById.get(subjectId) ?? "Unknown",
        class: `${classLabel} · ${yearId}`,
        score: current,
        up: agg.prevScores.length === 0 || current >= prev,
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);

  // ---- Attendance: share of expected subject sittings actually attended ----
  let attendance = Array.from(classSittings.entries())
    .map(([classId, acc]) => ({
      label: classNameById.get(classId) ?? "—",
      value: acc.total > 0 ? Math.round((acc.present / acc.total) * 100) : 0,
    }))
    .sort((a, b) => a.label.localeCompare(b.label))
    .slice(0, 6);
  if (attendance.length === 0) {
    attendance = (classResult.data ?? []).slice(0, 6).map((c) => ({ label: c.name, value: 0 }));
  }

  return {
    totalStudents,
    teachingStaff,
    activeClasses,
    totalSubjects,
    avgPerformance,
    attendance,
    genderDistribution,
    performanceTrend,
    subjectPerformance,
  };
}

// ---------------------------------------------------------------
// Students (Registration CRUD)
// ---------------------------------------------------------------
export type Gender = "Male" | "Female";

export interface DbStudentRow {
  id: string;
  registration_no: string | null;
  first_name: string;
  middle_name: string | null;
  last_name: string;
  gender: Gender;
  phone: string | null;
  class_id: string | null;
  stream_id: string | null;
  school_classes?: { name: string } | null;
  streams?: { name: string } | null;
}

export interface StudentListResult {
  rows: DbStudentRow[];
  total: number;
}

export interface StudentListParams {
  search?: string;
  classId?: string;
  streamId?: string;
  page: number;
  pageSize: number;
}

export async function fetchStudents(params: StudentListParams): Promise<StudentListResult> {
  let query = supabase
    .from("students")
    .select("*, school_classes(name), streams(name)", { count: "exact" })
    .eq("status", "Active");

  if (params.classId) query = query.eq("class_id", params.classId);
  if (params.streamId) query = query.eq("stream_id", params.streamId);

  const keyword = params.search?.trim().toLowerCase();
  if (keyword) {
    query = query.or(
      `registration_no.ilike.%${keyword}%,first_name.ilike.%${keyword}%,middle_name.ilike.%${keyword}%,last_name.ilike.%${keyword}%,phone.ilike.%${keyword}%`,
    );
  }

  query = query
    .order("gender", { ascending: true })
    .order("registration_no", { ascending: true, nullsFirst: false })
    .order("last_name", { ascending: true })
    .order("first_name", { ascending: true })
    .range((params.page - 1) * params.pageSize, params.page * params.pageSize - 1);

  const { data, count, error } = await query;
  if (error) throw error;
  return { rows: (data ?? []) as DbStudentRow[], total: count ?? 0 };
}

export interface StudentInput {
  registration_no?: string | null;
  first_name: string;
  middle_name: string | null;
  last_name: string;
  gender: Gender;
  phone: string | null;
  class_id: string | null;
  stream_id: string | null;
}

export async function insertStudent(input: StudentInput): Promise<DbStudentRow> {
  const { data, error } = await supabase.from("students").insert(input).select().single();
  if (error) throw error;
  return data as DbStudentRow;
}

export async function updateStudent(id: string, input: StudentInput): Promise<DbStudentRow> {
  const { data, error } = await supabase.from("students").update(input).eq("id", id).select().single();
  if (error) throw error;
  return data as DbStudentRow;
}

export async function deleteStudent(id: string): Promise<void> {
  const { error } = await supabase.from("students").delete().eq("id", id);
  if (error) throw error;
}

export async function deleteStudents(ids: string[]): Promise<void> {
  if (!ids.length) return;
  const { error } = await supabase.from("students").delete().in("id", ids);
  if (error) throw error;
}

export async function assignMissingStudentRegistrations(): Promise<number> {
  const { data, error } = await supabase.rpc("assign_missing_student_registrations");
  if (error) throw error;
  return typeof data === "number" ? data : 0;
}

// ---------------------------------------------------------------
// Students — Subject assignments
// ---------------------------------------------------------------
export async function fetchStudentSubjects(
  studentId: string,
  academicYear?: string,
): Promise<string[]> {
  const year = academicYear ?? (await loadActiveYearId(supabase));
  const { data, error } = await supabase
    .from("student_subjects")
    .select("subject_id")
    .eq("student_id", studentId)
    .eq("academic_year", year);
  if (error) throw error;
  return Array.from(new Set((data ?? []).map((row) => row.subject_id)));
}

export interface EnrollmentStreamStat {
  classId: string | null;
  className: string;
  formLevel: number | null;
  streamId: string | null;
  streamName: string;
  male: number;
  female: number;
  total: number;
}

export interface EnrollmentSubjectStat {
  subjectId: string;
  subjectName: string;
  streams: EnrollmentStreamStat[];
  male: number;
  female: number;
  total: number;
}

export interface EnrollmentStatistics {
  streams: EnrollmentStreamStat[];
  subjects: EnrollmentSubjectStat[];
  male: number;
  female: number;
  total: number;
}

export async function fetchEnrollmentStatistics(year?: string): Promise<EnrollmentStatistics> {
  const activeYear = year && /^\d{4}$/.test(year) ? year : await loadActiveYearId(supabase);
  const [classes, studentsResult, subjectsResult, assignmentsResult] = await Promise.all([
    fetchClassesWithStreams(),
    supabase.from("students").select("id, gender, class_id, stream_id").eq("status", "Active"),
    supabase.from("subjects").select("id, name").order("name"),
    supabase.from("student_subjects").select("student_id, subject_id").eq("academic_year", activeYear),
  ]);

  if (studentsResult.error) throw studentsResult.error;
  if (subjectsResult.error) throw subjectsResult.error;
  if (assignmentsResult.error) throw assignmentsResult.error;

  const streams: EnrollmentStreamStat[] = [];
  const streamById = new Map<string, EnrollmentStreamStat>();
  for (const cls of classes) {
    for (const stream of cls.streams) {
      const row: EnrollmentStreamStat = {
        classId: cls.id,
        className: cls.name,
        formLevel: cls.form_level,
        streamId: stream.id,
        streamName: stream.name,
        male: 0,
        female: 0,
        total: 0,
      };
      streams.push(row);
      streamById.set(stream.id, row);
    }
  }

  const students = (studentsResult.data ?? []) as { id: string; gender: Gender; class_id: string | null; stream_id: string | null }[];
  const fallbackStreams = new Map<string, EnrollmentStreamStat>();
  function statForStudent(student: { class_id: string | null; stream_id: string | null }): EnrollmentStreamStat {
    if (student.stream_id && streamById.has(student.stream_id)) return streamById.get(student.stream_id)!;
    const key = `${student.class_id ?? "unassigned"}:unassigned`;
    const existing = fallbackStreams.get(key);
    if (existing) return existing;
    const className = classes.find((item) => item.id === student.class_id)?.name ?? "Unassigned";
    const row: EnrollmentStreamStat = {
      classId: student.class_id,
      className,
      formLevel: classes.find((item) => item.id === student.class_id)?.form_level ?? null,
      streamId: null,
      streamName: "Unassigned",
      male: 0,
      female: 0,
      total: 0,
    };
    fallbackStreams.set(key, row);
    streams.push(row);
    return row;
  }

  for (const student of students) {
    const row = statForStudent(student);
    if (student.gender === "Male") row.male += 1;
    if (student.gender === "Female") row.female += 1;
    row.total += 1;
  }

  streams.sort((a, b) => a.className.localeCompare(b.className) || a.streamName.localeCompare(b.streamName));
  const subjectRows = Array.from(
    ((subjectsResult.data ?? []) as { id: string; name: string }[]).reduce(
      (grouped, subject) => {
        const key = subject.name.trim().toLocaleLowerCase();
        const existing = grouped.get(key);
        if (existing) {
          existing.ids.push(subject.id);
        } else {
          grouped.set(key, { id: subject.id, name: subject.name.trim(), ids: [subject.id] });
        }
        return grouped;
      },
      new Map<string, { id: string; name: string; ids: string[] }>(),
    ).values(),
  );
  const assignments = (assignmentsResult.data ?? []) as { student_id: string; subject_id: string }[];
  const studentById = new Map(students.map((student) => [student.id, student]));
  const assignmentsBySubject = new Map<string, { student_id: string; subject_id: string }[]>();
  for (const assignment of assignments) {
    const subjectAssignments = assignmentsBySubject.get(assignment.subject_id) ?? [];
    subjectAssignments.push(assignment);
    assignmentsBySubject.set(assignment.subject_id, subjectAssignments);
  }
  const subjects = subjectRows.map((subject) => {
    const counts = new Map<string, EnrollmentStreamStat>();
    const subjectStudents = subject.ids
      .flatMap((subjectId) => assignmentsBySubject.get(subjectId) ?? [])
      .map((assignment) => studentById.get(assignment.student_id))
      .filter((student): student is (typeof students)[number] => Boolean(student));
    const uniqueSubjectStudents = Array.from(
      new Map(subjectStudents.map((student) => [student.id, student])).values(),
    );
    for (const student of uniqueSubjectStudents) {
      const overallStream = statForStudent(student);
      const key = `${overallStream.classId ?? "unassigned"}:${overallStream.streamId ?? "unassigned"}`;
      const row = counts.get(key) ?? {
        ...overallStream,
        male: 0,
        female: 0,
        total: 0,
      };
      if (student.gender === "Male") row.male += 1;
      if (student.gender === "Female") row.female += 1;
      row.total += 1;
      counts.set(key, row);
    }
    const subjectStreams = streams
      .map((stream) => {
        const key = `${stream.classId ?? "unassigned"}:${stream.streamId ?? "unassigned"}`;
        return counts.get(key) ?? { ...stream, male: 0, female: 0, total: 0 };
      })
      .filter((stream) => stream.total > 0);
    const male = subjectStreams.reduce((sum, row) => sum + row.male, 0);
    const female = subjectStreams.reduce((sum, row) => sum + row.female, 0);
    return { subjectId: subject.id, subjectName: subject.name, streams: subjectStreams, male, female, total: male + female };
  });

  const male = students.filter((student) => student.gender === "Male").length;
  const female = students.filter((student) => student.gender === "Female").length;
  return { streams, subjects, male, female, total: male + female };
}

export async function saveStudentSubjects(
  studentId: string,
  subjectIds: string[],
  academicYear?: string,
): Promise<void> {
  const year = academicYear ?? (await loadActiveYearId(supabase));
  const { data: currentRows, error: currentError } = await supabase
    .from("student_subjects")
    .select("subject_id, subjects(subject_type)")
    .eq("student_id", studentId)
    .eq("academic_year", year);
  if (currentError) throw currentError;

  const currentIds = (currentRows ?? []).map((row) => row.subject_id);
  const currentSubjectTypes = new Map(
    (currentRows ?? []).map((row) => {
      const subject = Array.isArray(row.subjects) ? row.subjects[0] : row.subjects;
      return [row.subject_id, subject?.subject_type] as const;
    }),
  );
  const desiredIds = new Set(subjectIds);
  const optionalIdsToRemove = currentIds.filter(
    (id) => currentSubjectTypes.get(id) !== "Compulsory" && !desiredIds.has(id),
  );

  if (optionalIdsToRemove.length > 0) {
    const { error: deleteError } = await supabase
      .from("student_subjects")
      .delete()
      .eq("student_id", studentId)
      .eq("academic_year", year)
      .in("subject_id", optionalIdsToRemove);
    if (deleteError) throw deleteError;
  }

  const idsToAdd = subjectIds.filter((id) => !currentIds.includes(id));
  if (idsToAdd.length === 0) return;
  const { error: insertError } = await supabase
    .from("student_subjects")
    .upsert(
      idsToAdd.map((subject_id) => ({ student_id: studentId, subject_id, academic_year: year })),
      { onConflict: "student_id,subject_id,academic_year", ignoreDuplicates: true },
    );
  if (insertError) throw insertError;
}

// ---------------------------------------------------------------
// Teachers (Staff CRUD)
// ---------------------------------------------------------------
export type StaffRole = "Headmaster" | "Academic" | "Teacher";
export const STAFF_ROLES: StaffRole[] = ["Headmaster", "Academic", "Teacher"];

export interface DbTeacherRow {
  id: string;
  name: string;
  role: string;
  first_name: string | null;
  middle_name: string | null;
  last_name: string | null;
  gender: Gender | null;
  phone: string | null;
  email: string | null;
  password: string | null;
  auth_user_id: string | null;
  subject_id: string | null;
  created_at: string;
}

export interface TeacherInput {
  first_name: string;
  middle_name: string | null;
  last_name: string;
  gender: Gender;
  phone: string | null;
  email: string | null;
  password: string | null;
  role: StaffRole;
}

export interface TeacherListParams {
  search?: string;
  page: number;
  pageSize: number;
}

export async function fetchTeachers(params: TeacherListParams): Promise<{ rows: DbTeacherRow[]; total: number }> {
  let query = supabase
    .from("staff")
    .select("*", { count: "exact" })
    .order("last_name", { ascending: true })
    .order("first_name", { ascending: true });

  const keyword = params.search?.trim().toLowerCase();
  if (keyword) {
    query = query.or(
      `name.ilike.%${keyword}%,first_name.ilike.%${keyword}%,last_name.ilike.%${keyword}%,email.ilike.%${keyword}%,phone.ilike.%${keyword}%`,
    );
  }

  query = query.range((params.page - 1) * params.pageSize, params.page * params.pageSize - 1);

  const { data, count, error } = await query;
  if (error) throw error;
  return { rows: (data ?? []) as DbTeacherRow[], total: count ?? 0 };
}

export async function insertTeacher(input: TeacherInput): Promise<DbTeacherRow> {
  const fullName = [input.first_name, input.middle_name, input.last_name].filter(Boolean).join(" ");
  const { data, error } = await supabase
    .from("staff")
    .insert({
      name: fullName,
      role: input.role,
      first_name: input.first_name,
      middle_name: input.middle_name,
      last_name: input.last_name,
      gender: input.gender,
      phone: input.phone,
      email: input.email,
      password: input.password,
    })
    .select()
    .single();
  if (error) throw error;
  return data as DbTeacherRow;
}

export async function updateTeacher(id: string, input: TeacherInput): Promise<DbTeacherRow> {
  const fullName = [input.first_name, input.middle_name, input.last_name].filter(Boolean).join(" ");
  const { data, error } = await supabase
    .from("staff")
    .update({
      name: fullName,
      role: input.role,
      first_name: input.first_name,
      middle_name: input.middle_name,
      last_name: input.last_name,
      gender: input.gender,
      phone: input.phone,
      email: input.email,
      password: input.password,
    })
    .eq("id", id)
    .select()
    .single();
  if (error) throw error;
  return data as DbTeacherRow;
}

export async function deleteTeacher(id: string): Promise<void> {
  const { error } = await supabase.from("staff").delete().eq("id", id);
  if (error) throw error;
}

export async function deleteTeachers(ids: string[]): Promise<void> {
  if (!ids.length) return;
  const { error } = await supabase.from("staff").delete().in("id", ids);
  if (error) throw error;
}

// ---------------------------------------------------------------
// Teaching Assignments
// ---------------------------------------------------------------
export interface TeachingAssignment {
  id: string;
  teacher_id: string;
  subject_id: string;
  class_id: string;
  stream_id: string;
}

export type TeachingScope = "General" | "Vocational" | "Both";

export async function fetchTeachingAssignments(
  teacherId: string,
  academicYear?: string,
): Promise<TeachingAssignment[]> {
  const year = academicYear ?? (await loadActiveYearId(supabase));
  const { data, error } = await supabase
    .from("teaching_assignments")
    .select("id, teacher_id, subject_id, class_id, stream_id")
    .eq("teacher_id", teacherId)
    .eq("academic_year", year);
  if (error) throw error;
  return (data ?? []) as TeachingAssignment[];
}

export async function fetchTeachingAssignmentCounts(
  teacherIds: string[],
  academicYear?: string,
): Promise<Record<string, number>> {
  if (teacherIds.length === 0) return {};
  const year = academicYear ?? (await loadActiveYearId(supabase));
  const { data, error } = await supabase
    .from("teaching_assignments")
    .select("teacher_id")
    .in("teacher_id", teacherIds)
    .eq("academic_year", year);
  if (error) throw error;
  const counts: Record<string, number> = Object.fromEntries(teacherIds.map((id) => [id, 0]));
  for (const row of data ?? []) {
    if (row.teacher_id in counts) counts[row.teacher_id] += 1;
  }
  return counts;
}

export async function saveTeachingAssignments(
  teacherId: string,
  assignments: { subject_id: string; class_id: string; stream_id: string }[],
  academicYear?: string,
): Promise<void> {
  const year = academicYear ?? (await loadActiveYearId(supabase));
  const { error: deleteError } = await supabase
    .from("teaching_assignments")
    .delete()
    .eq("teacher_id", teacherId)
    .eq("academic_year", year);
  if (deleteError) throw deleteError;
  if (assignments.length === 0) return;
  const { error: insertError } = await supabase
    .from("teaching_assignments")
    .insert(assignments.map((a) => ({ ...a, teacher_id: teacherId, academic_year: year })));
  if (insertError) throw insertError;
}

// ---------------------------------------------------------------
// Teacher dashboard (assignments + students + subject-scoped stats)
// ---------------------------------------------------------------
export async function fetchTeacherByAuth(authUserId: string): Promise<DbTeacherRow | null> {
  const { data, error } = await supabase
    .from("staff")
    .select("*")
    .eq("auth_user_id", authUserId)
    .eq("role", "Teacher")
    .maybeSingle();
  if (error) throw error;
  return (data as DbTeacherRow | null) ?? null;
}

export interface TeacherSubjectStudent {
  id: string;
  first_name: string;
  middle_name: string | null;
  last_name: string;
  gender: Gender;
  phone: string | null;
}

export interface TeacherAssignmentGroup {
  assignment_id: string;
  subject_id: string;
  subject_code: string;
  subject_name: string;
  class_id: string;
  class_name: string;
  stream_id: string;
  stream_name: string;
  students: TeacherSubjectStudent[];
}

export interface TeacherDashboardData {
  assignments: TeacherAssignmentGroup[];
  subjectCount: number;
  classCount: number;
  studentCount: number;
  enrollmentCount: number;
  avgPerformance: number;
  performanceTrend: { label: string; value: number }[];
  subjectPerformance: { subject: string; class: string; score: number; up: boolean }[];
  genderDistribution: { label: string; value: number }[];
}

function emptyTeacherDashboard(): TeacherDashboardData {
  return {
    assignments: [],
    subjectCount: 0,
    classCount: 0,
    studentCount: 0,
    enrollmentCount: 0,
    avgPerformance: 0,
    performanceTrend: [
      { label: "Term 1", value: 0 },
      { label: "Term 2", value: 0 },
    ],
    subjectPerformance: [],
    genderDistribution: [
      { label: "Boys", value: 0 },
      { label: "Girls", value: 0 },
    ],
  };
}

export async function fetchTeacherDashboard(teacherId: string, yearId: string, term: number): Promise<TeacherDashboardData> {
  const { data: assignmentRows, error: taError } = await supabase
    .from("teaching_assignments")
    .select("id, subject_id, class_id, stream_id, subject:subjects(code, name), class:school_classes(name), stream:streams(name)")
    .eq("teacher_id", teacherId)
    .eq("academic_year", yearId);
  if (taError) throw taError;

  interface RawTa {
    id: string;
    subject_id: string;
    class_id: string;
    stream_id: string;
    subject: { code: string; name: string }[] | { code: string; name: string } | null;
    class: { name: string }[] | { name: string } | null;
    stream: { name: string }[] | { name: string } | null;
  }

  const base = (assignmentRows ?? []).map((row) => {
    const raw = row as unknown as RawTa;
    const subject = Array.isArray(raw.subject) ? raw.subject[0] : raw.subject;
    const klass = Array.isArray(raw.class) ? raw.class[0] : raw.class;
    const stream = Array.isArray(raw.stream) ? raw.stream[0] : raw.stream;
    return {
      assignment_id: raw.id,
      subject_id: raw.subject_id,
      class_id: raw.class_id,
      stream_id: raw.stream_id,
      subject_code: subject?.code ?? "",
      subject_name: subject?.name ?? "Unknown",
      class_name: klass?.name ?? "Unknown",
      stream_name: stream?.name ?? "Unknown",
    };
  });

  if (base.length === 0) return emptyTeacherDashboard();

  const streamIds = [...new Set(base.map((a) => a.stream_id))];
  const subjectIds = [...new Set(base.map((a) => a.subject_id))];
  const classIds = [...new Set(base.map((a) => a.class_id))];

  const [{ data: students, error: studentsError }, { data: membership, error: membershipError }] = await Promise.all([
    supabase
      .from("students")
      .select("id, first_name, middle_name, last_name, gender, phone, stream_id")
      .eq("status", "Active")
      .in("stream_id", streamIds),
    supabase
      .from("student_subjects")
      .select("student_id, subject_id")
      .eq("academic_year", yearId)
      .in("subject_id", subjectIds),
  ]);
  if (studentsError) throw studentsError;
  if (membershipError) throw membershipError;

  const studentById = new Map<string, TeacherSubjectStudent>();
  for (const s of students ?? []) {
    studentById.set(s.id, {
      id: s.id,
      first_name: s.first_name,
      middle_name: s.middle_name,
      last_name: s.last_name,
      gender: s.gender as Gender,
      phone: s.phone,
    });
  }
  const membershipSet = new Set((membership ?? []).map((m) => `${m.student_id}:${m.subject_id}`));

  const assignments = base
    .map((a) => ({
      ...a,
      students: (students ?? [])
        .filter((s) => s.stream_id === a.stream_id && membershipSet.has(`${s.id}:${a.subject_id}`))
        .map((s) => studentById.get(s.id)!)
        .sort((x, y) => x.last_name.localeCompare(y.last_name) || x.first_name.localeCompare(y.first_name)),
    }))
    .sort((x, y) => x.subject_name.localeCompare(y.subject_name) || x.class_name.localeCompare(y.class_name) || x.stream_name.localeCompare(y.stream_name));

  const distinctStudents = new Map<string, TeacherSubjectStudent>();
  for (const a of assignments) for (const s of a.students) distinctStudents.set(s.id, s);
  const subjectCount = new Set(assignments.map((a) => a.subject_id)).size;
  const classCount = new Set(assignments.map((a) => a.class_id)).size;
  const studentCount = distinctStudents.size;
  const enrollmentCount = assignments.reduce((sum, a) => sum + a.students.length, 0);

  // ---- Performance scoped to the teacher's subject × class pairs (live exam marks) ----
  const pairKey = (subjectId: string, classId: string) => `${subjectId}:${classId}`;
  const pairSet = new Set(assignments.map((a) => pairKey(a.subject_id, a.class_id)));
  const subjectNameById = new Map(assignments.map((a) => [a.subject_id, a.subject_name]));
  const classNameById = new Map(assignments.map((a) => [a.class_id, a.class_name]));

  const { data: yearExams, error: yearExamsError } = await supabase
    .from("exams")
    .select("id, start_date")
    .gte("start_date", `${yearId}-01-01`)
    .lt("start_date", `${Number(yearId) + 1}-01-01`);
  if (yearExamsError) throw yearExamsError;

  const examIds = (yearExams ?? []).map((exam) => exam.id);
  const examTermById = new Map((yearExams ?? []).map((exam) => [exam.id, termOfDate(exam.start_date)]));

  interface TeacherMarkRow {
    exam_id: string;
    subject_id: string;
    class_id: string;
    theory_score: number | null;
    practical_score: number | null;
    is_absent: boolean;
  }

  const markRows = examIds.length
    ? await fetchAllRows<TeacherMarkRow>((from, to) =>
        supabase
          .from("exam_marks")
          .select("exam_id, subject_id, class_id, theory_score, practical_score, is_absent")
          .in("exam_id", examIds)
          .in("subject_id", subjectIds)
          .in("class_id", classIds)
          .range(from, to),
      )
    : [];

  const termScores: Record<number, number[]> = { 1: [], 2: [] };
  const periodScores: number[] = [];
  const prevTerm = term === 1 ? 2 : 1;
  const subjAgg = new Map<string, { subject: string; klass: string; scores: number[]; prevScores: number[] }>();

  for (const mark of markRows) {
    if (!pairSet.has(pairKey(mark.subject_id, mark.class_id))) continue;
    const markTerm = examTermById.get(mark.exam_id);
    if (!markTerm) continue;
    const score = computeSubjectScore(mark.theory_score, mark.practical_score, mark.is_absent);
    if (score === null) continue;

    termScores[markTerm].push(score);

    const key = pairKey(mark.subject_id, mark.class_id);
    const acc = subjAgg.get(key) ?? {
      subject: subjectNameById.get(mark.subject_id) ?? "Unknown",
      klass: classNameById.get(mark.class_id) ?? "Unknown",
      scores: [],
      prevScores: [],
    };
    if (markTerm === term) {
      periodScores.push(score);
      acc.scores.push(score);
    } else if (term === 2 && markTerm === prevTerm) {
      acc.prevScores.push(score);
    }
    subjAgg.set(key, acc);
  }

  const avgPerformance = average(periodScores);

  const performanceTrend = [1, 2].map((t) => ({
    label: `Term ${t}`,
    value: average(termScores[t]),
  }));

  const subjectPerformance = Array.from(subjAgg.values())
    .filter((s) => s.scores.length > 0)
    .map((s) => {
      const current = average(s.scores);
      const prev = average(s.prevScores);
      return { subject: s.subject, class: s.klass, score: current, up: s.prevScores.length === 0 || current >= prev };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 6);

  // ---- Gender distribution across the teacher's students ----
  const male = [...distinctStudents.values()].filter((s) => s.gender === "Male").length;
  const female = [...distinctStudents.values()].filter((s) => s.gender === "Female").length;
  const genderTotal = male + female;
  const genderDistribution = [
    { label: "Boys", value: genderTotal ? Math.round((male / genderTotal) * 100) : 0 },
    { label: "Girls", value: genderTotal ? Math.round((female / genderTotal) * 100) : 0 },
  ];

  return {
    assignments,
    subjectCount,
    classCount,
    studentCount,
    enrollmentCount,
    avgPerformance,
    performanceTrend,
    subjectPerformance,
    genderDistribution,
  };
}

// ---------------------------------------------------------------
// Exams
// ---------------------------------------------------------------
export type ExamStatus = "draft" | "active" | "processing" | "published";

export interface DbExamRow {
  id: string;
  name: string;
  start_date: string;
  end_date: string;
  has_practical: boolean;
  status: ExamStatus;
  marks_open: boolean;
  created_at: string;
  class_count: number;
  subject_count: number;
}

export interface DbExamClass {
  id: string;
  name: string;
  subjects: { id: string; code: string; name: string; has_practical: boolean }[];
}

export interface DbExamDetail {
  id: string;
  name: string;
  start_date: string;
  end_date: string;
  has_practical: boolean;
  status: ExamStatus;
  marks_open: boolean;
  created_at: string;
  classes: DbExamClass[];
}

export interface ExamClassSubjects {
  class_id: string;
  subject_ids: string[];
}

export interface ExamInput {
  name: string;
  start_date: string;
  end_date: string;
  has_practical: boolean;
  class_subjects: ExamClassSubjects[];
}

export interface ExamListParams {
  search?: string;
  page: number;
  pageSize: number;
  /** When true, only exams of the active academic year are returned. */
  scopeToActiveYear?: boolean;
  /** Fetch exams belonging to a specific academic year (from start_date). */
  year?: string;
}

/** Years that have exams in the database, plus the configured active year. */
export async function fetchExamYears(): Promise<{
  years: string[];
  activeYear: string;
  exams: { id: string; name: string; start_date: string; status: string }[];
}> {
  const [activeYear, result] = await Promise.all([
    loadActiveYearId(supabase),
    supabase
      .from("exams")
      .select("id, name, start_date, status")
      .order("start_date", { ascending: false }),
  ]);
  if (result.error) throw result.error;
  const exams = ((result.data ?? []) as { id: string; name: string; start_date: string; status: string }[])
    .filter((exam) => exam.status !== "draft" && /^\d{4}-\d{2}-\d{2}/.test(exam.start_date));
  const years = Array.from(new Set([...exams.map((exam) => examYearOf(exam.start_date)), activeYear]))
    .filter((year) => /^\d{4}$/.test(year))
    .sort((a, b) => b.localeCompare(a));
  return { years, activeYear, exams };
}

export async function fetchExams(params: ExamListParams): Promise<{ rows: DbExamRow[]; total: number }> {
  let query = supabase
    .from("exams")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false });

  const year = params.year ?? (params.scopeToActiveYear ? await loadActiveYearId(supabase) : "");
  if (year && /^\d{4}$/.test(year)) {
    query = query
      .gte("start_date", `${year}-01-01`)
      .lt("start_date", `${Number(year) + 1}-01-01`);
  }

  const keyword = params.search?.trim().toLowerCase();
  if (keyword) query = query.ilike("name", `%${keyword}%`);

  query = query.range((params.page - 1) * params.pageSize, params.page * params.pageSize - 1);

  const { data, count, error } = await query;
  if (error) throw error;

  const ids = (data ?? []).map((r) => r.id);
  let classRows: { data: { exam_id: string }[] | null; error: unknown } | null = null;
  let subjectRows: { data: { exam_id: string }[] | null; error: unknown } | null = null;

  if (ids.length > 0) {
    [classRows, subjectRows] = await Promise.all([
      supabase.from("exam_classes").select("exam_id").in("exam_id", ids),
      supabase.from("exam_class_subjects").select("exam_id").in("exam_id", ids),
    ]);
  } else {
    classRows = { data: [], error: null };
    subjectRows = { data: [], error: null };
  }
  if (classRows.error) throw classRows.error;
  if (subjectRows.error) throw subjectRows.error;

  const classCounts = new Map<string, number>();
  for (const row of classRows.data ?? []) classCounts.set(row.exam_id, (classCounts.get(row.exam_id) ?? 0) + 1);
  const subjectCounts = new Map<string, number>();
  for (const row of subjectRows.data ?? []) subjectCounts.set(row.exam_id, (subjectCounts.get(row.exam_id) ?? 0) + 1);

  const rows = (data ?? []).map((r) => ({
    id: r.id,
    name: r.name,
    start_date: r.start_date,
    end_date: r.end_date,
    has_practical: r.has_practical,
    status: r.status as ExamStatus,
    marks_open: Boolean(r.marks_open),
    created_at: r.created_at,
    class_count: classCounts.get(r.id) ?? 0,
    subject_count: subjectCounts.get(r.id) ?? 0,
  }));

  return { rows, total: count ?? 0 };
}

async function replaceExamRelations(
  examId: string,
  classSubjects: ExamClassSubjects[],
): Promise<void> {
  const { error: delClasses } = await supabase.from("exam_classes").delete().eq("exam_id", examId);
  if (delClasses) throw delClasses;
  const { error: delSubjectLinks } = await supabase.from("exam_class_subjects").delete().eq("exam_id", examId);
  if (delSubjectLinks) throw delSubjectLinks;

  const classIds = classSubjects.map((c) => c.class_id);
  if (classIds.length > 0) {
    const { error: insClasses } = await supabase
      .from("exam_classes")
      .insert(classIds.map((class_id) => ({ exam_id: examId, class_id })));
    if (insClasses) throw insClasses;
  }

  const subjectLinks = classSubjects.flatMap((c) =>
    c.subject_ids.map((subject_id) => ({ exam_id: examId, class_id: c.class_id, subject_id })),
  );
  if (subjectLinks.length > 0) {
    const { error: insSubjects } = await supabase.from("exam_class_subjects").insert(subjectLinks);
    if (insSubjects) throw insSubjects;
  }
}

export async function insertExam(input: ExamInput): Promise<DbExamRow> {
  const { data, error } = await supabase
    .from("exams")
    .insert({ name: input.name, start_date: input.start_date, end_date: input.end_date, has_practical: input.has_practical })
    .select()
    .single();
  if (error) throw error;
  await replaceExamRelations(data.id, input.class_subjects);
  const subjectCount = input.class_subjects.reduce((sum, c) => sum + c.subject_ids.length, 0);
  return {
    ...(data as Omit<DbExamRow, "class_count" | "subject_count">),
    class_count: input.class_subjects.length,
    subject_count: subjectCount,
  };
}

export async function updateExam(id: string, input: ExamInput): Promise<void> {
  const { error } = await supabase
    .from("exams")
    .update({ name: input.name, start_date: input.start_date, end_date: input.end_date, has_practical: input.has_practical })
    .eq("id", id);
  if (error) throw error;
  await replaceExamRelations(id, input.class_subjects);
}

export async function updateExamStatus(id: string, status: ExamStatus): Promise<void> {
  const patch: { status: ExamStatus; marks_open?: boolean } = { status };
  // Publishing an exam always locks marks entry so it can only be edited
  // again after the Academic office explicitly re-opens it.
  if (status === "published") patch.marks_open = false;
  const { error } = await supabase.from("exams").update(patch).eq("id", id);
  if (error) throw error;
}

// Re-open / close marks entry for a published exam. When an exam is not
// published marks are always editable, so this only matters once published.
export async function setExamMarksOpen(id: string, open: boolean): Promise<void> {
  const { error } = await supabase.from("exams").update({ marks_open: open }).eq("id", id);
  if (error) throw error;
}

export async function deleteExam(id: string): Promise<void> {
  const { error } = await supabase.from("exams").delete().eq("id", id);
  if (error) throw error;
}

export async function fetchExamDetail(examId: string): Promise<DbExamDetail> {
  const { data: exam, error } = await supabase.from("exams").select("*").eq("id", examId).single();
  if (error) throw error;

  interface ClassSubjectRel {
    class_id: string;
    subject: { code: string; name: string; has_practical: boolean }[] | { code: string; name: string; has_practical: boolean } | null;
    subject_id: string;
  }

  const [classRels, subjectRels] = await Promise.all([
    supabase
      .from("exam_classes")
      .select("class_id, class:school_classes(name)")
      .eq("exam_id", examId),
    supabase
      .from("exam_class_subjects")
      .select("class_id, subject_id, subject:subjects(code, name, has_practical)")
      .eq("exam_id", examId),
  ]);
  if (classRels.error) throw classRels.error;
  if (subjectRels.error) throw subjectRels.error;

  const classNames = new Map<string, string>();
  for (const row of classRels.data ?? []) {
    const raw = row as unknown as { class_id: string; class: { name: string }[] | { name: string } | null };
    const name = Array.isArray(raw.class) ? raw.class[0] : raw.class;
    classNames.set(raw.class_id, name?.name ?? "Unknown");
  }

  const subjectByClass = new Map<string, { id: string; code: string; name: string; has_practical: boolean }[]>();
  for (const row of (subjectRels.data ?? []) as unknown as ClassSubjectRel[]) {
    const s = Array.isArray(row.subject) ? row.subject[0] : row.subject;
    const subject = { id: row.subject_id, code: s?.code ?? "", name: s?.name ?? "Unknown", has_practical: s?.has_practical ?? false };
    const list = subjectByClass.get(row.class_id) ?? [];
    list.push(subject);
    subjectByClass.set(row.class_id, list);
  }

  const classes: DbExamClass[] = Array.from(classNames.entries())
    .map(([id, name]) => ({
      id,
      name,
      subjects: (subjectByClass.get(id) ?? []).sort((a, b) => a.name.localeCompare(b.name)),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  return {
    ...(exam as Omit<DbExamDetail, "classes">),
    classes,
  };
}

// ── Exam marks ────────────────────────────────────────────

export interface DbExamMarkStudent {
  student_id: string;
  registration_no: string | null;
  first_name: string;
  middle_name: string | null;
  last_name: string;
  gender: string;
  stream_id: string | null;
  stream_name: string;
  subjects: string[];
}

export interface ExamMarksClass {
  class_id: string;
  class_name: string;
  subjects: { id: string; code: string; name: string; has_practical: boolean }[];
  students: DbExamMarkStudent[];
}

export interface ExamMarkCell {
  theory: number | null;
  practical: number | null;
  is_absent: boolean;
}

export interface ExamMarksData {
  marks: Record<string, ExamMarkCell>;
  classes: ExamMarksClass[];
}

function markKey(studentId: string, subjectId: string): string {
  return `${studentId}|${subjectId}`;
}

function compareRegistrationNo(a: string | null, b: string | null): number {
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
}

function byRegistrationNo(a: DbExamMarkStudent, b: DbExamMarkStudent): number {
  return (
    compareRegistrationNo(a.registration_no, b.registration_no) ||
    a.last_name.localeCompare(b.last_name) ||
    a.first_name.localeCompare(b.first_name)
  );
}

export async function fetchExamMarks(examId: string): Promise<ExamMarksData> {
  const detail = await fetchExamDetail(examId);
  const classIds = detail.classes.map((c) => c.id);
  const examYear = examYearOf(detail.start_date);

  const { data: studentData, error: studentErr } =
    classIds.length > 0
      ? await supabase
          .from("students")
          .select("id, registration_no, first_name, middle_name, last_name, gender, class_id, stream_id, stream:streams(name)")
          .in("class_id", classIds)
          .or(studentsForExamYearFilter(examYear))
      : { data: null, error: null };
  if (studentErr) throw studentErr;

  let subjectLinks: { data: { student_id: string; subject_id: string }[] | null; error: unknown } = { data: [], error: null };
  let marksRows: { data: { student_id: string; subject_id: string; theory_score: number | null; practical_score: number | null; is_absent: boolean }[] | null; error: unknown } = { data: [], error: null };

  if (classIds.length > 0) {
    const studentIds = (studentData ?? []).map((student) => student.id);
    const studentIdBatches: string[][] = [];
    for (let i = 0; i < studentIds.length; i += 100) {
      studentIdBatches.push(studentIds.slice(i, i + 100));
    }

    const [subjectLinkBatches, fetchedMarks] = await Promise.all([
      Promise.all(
        studentIdBatches.map((batch) =>
          supabase
            .from("student_subjects")
            .select("student_id, subject_id")
            .eq("academic_year", examYear)
            .in("student_id", batch),
        ),
      ),
      supabase.from("exam_marks").select("student_id, subject_id, theory_score, practical_score, is_absent").eq("exam_id", examId).in("class_id", classIds),
    ]);

    const subjectLinkError = subjectLinkBatches.find((result) => result.error)?.error;
    subjectLinks = {
      data: subjectLinkBatches.flatMap((result) => result.data ?? []),
      error: subjectLinkError ?? null,
    };
    marksRows = fetchedMarks;
  }
  if (subjectLinks.error) throw subjectLinks.error;
  if (marksRows.error) throw marksRows.error;

  interface StudentRaw {
    id: string;
    registration_no: string | null;
    first_name: string;
    middle_name: string | null;
    last_name: string;
    gender: string;
    class_id: string;
    stream_id: string | null;
    stream: { name: string }[] | { name: string } | null;
  }

  const studentSubjects = new Map<string, Set<string>>();
  for (const row of subjectLinks.data ?? []) {
    const set = studentSubjects.get(row.student_id) ?? new Set<string>();
    set.add(row.subject_id);
    studentSubjects.set(row.student_id, set);
  }

  const marks: Record<string, ExamMarkCell> = {};
  for (const row of marksRows.data ?? []) {
    marks[markKey(row.student_id, row.subject_id)] = {
      theory: row.theory_score !== null ? Number(row.theory_score) : null,
      practical: row.practical_score !== null ? Number(row.practical_score) : null,
      is_absent: row.is_absent ?? false,
    };
  }

  const classes: ExamMarksClass[] = detail.classes.map((c) => {
    const studentsInClass: DbExamMarkStudent[] = [];
    for (const raw of (studentData ?? []) as unknown as StudentRaw[]) {
      if (raw.class_id !== c.id) continue;
      let streamName = "—";
      if (raw.stream_id) {
        const s = Array.isArray(raw.stream) ? raw.stream[0] : raw.stream;
        streamName = s?.name ?? "—";
      }
      studentsInClass.push({
        student_id: raw.id,
        registration_no: raw.registration_no,
        first_name: raw.first_name,
        middle_name: raw.middle_name,
        last_name: raw.last_name,
        gender: raw.gender,
        stream_id: raw.stream_id,
        stream_name: streamName,
        subjects: Array.from(studentSubjects.get(raw.id) ?? []),
      });
    }
    studentsInClass.sort(byRegistrationNo);
    return {
      class_id: c.id,
      class_name: c.name,
      subjects: c.subjects,
      students: studentsInClass,
    };
  });

  return { marks, classes };
}

export interface ExamMarkEntry {
  subject_id: string;
  student_id: string;
  theory_score: number | null;
  practical_score: number | null;
  is_absent: boolean;
  stream_id: string | null;
}

export async function saveExamMarks(
  examId: string,
  classId: string,
  entries: ExamMarkEntry[],
  clearKeys: { student_id: string; subject_id: string }[],
  onProgress?: (done: number, total: number) => void,
): Promise<void> {
  // Refuse to touch marks for a published exam unless the Academic office has
  // re-opened marks entry. The database enforces this too, but checking here
  // lets us surface a clear message.
  const { data: examRow, error: examErr } = await supabase
    .from("exams")
    .select("status, marks_open")
    .eq("id", examId)
    .single();
  if (examErr) throw examErr;
  if (examRow?.status === "published" && examRow?.marks_open !== true) {
    throw new Error("Marks entry is locked because this exam is published. Ask the Academic office to re-open marks entry.");
  }

  // Delete rows the user explicitly cleared (blanked a score that was previously
  // saved). Scoped per (student, subject) so marks saved earlier for other
  // students/subjects are never touched.
  if (clearKeys.length > 0) {
    const CLEAR_BATCH = 100;
    for (let i = 0; i < clearKeys.length; i += CLEAR_BATCH) {
      const chunk = clearKeys.slice(i, i + CLEAR_BATCH);
      const orFilter = chunk
        .map((k) => `and(subject_id.eq.${k.subject_id},student_id.eq.${k.student_id})`)
        .join(",");
      const { error: clearErr } = await supabase
        .from("exam_marks")
        .delete()
        .eq("exam_id", examId)
        .eq("class_id", classId)
        .or(orFilter);
      if (clearErr) throw clearErr;
    }
  }

  const BATCH_SIZE = 500;
  const rows = entries.map((e) => ({
    exam_id: examId,
    class_id: classId,
    stream_id: e.stream_id,
    subject_id: e.subject_id,
    student_id: e.student_id,
    theory_score: e.theory_score,
    practical_score: e.practical_score,
    is_absent: e.is_absent,
  }));

  for (let i = 0; i < rows.length; i += BATCH_SIZE) {
    const batch = rows.slice(i, i + BATCH_SIZE);
    const { error } = await supabase.from("exam_marks").upsert(batch, {
      onConflict: "exam_id,class_id,subject_id,student_id",
    });
    if (error) throw error;
    onProgress?.(Math.min(i + batch.length, rows.length), rows.length);
  }
}

// ── Exam attendance (printable signing sheets) ────────────
// Read-only projection of an exam: classes, their examined
// subjects, and the students enrolled per class/stream. Loaded
// with chunked `.in()` queries so exams with 1000+ students
// never hit a request that is too large.

export interface ExamAttendanceStudent {
  student_id: string;
  registration_no: string | null;
  first_name: string;
  middle_name: string | null;
  last_name: string;
  gender: string;
  stream_id: string | null;
  stream_name: string;
  subjects: string[];
}

export interface ExamAttendanceSubject {
  subject_id: string;
  code: string;
  name: string;
}

export interface ExamAttendanceClass {
  class_id: string;
  class_name: string;
  subjects: ExamAttendanceSubject[];
  students: ExamAttendanceStudent[];
}

export interface ExamAttendanceData {
  classes: ExamAttendanceClass[];
}

export async function fetchExamAttendance(examId: string): Promise<ExamAttendanceData> {
  const detail = await fetchExamDetail(examId);
  const classIds = detail.classes.map((c) => c.id);
  const examYear = examYearOf(detail.start_date);
  if (classIds.length === 0) return { classes: [] };

  const { data: studentData, error: studentErr } = await supabase
    .from("students")
    .select("id, registration_no, first_name, middle_name, last_name, gender, class_id, stream_id, stream:streams(name)")
    .in("class_id", classIds)
    .or(studentsForExamYearFilter(examYear));
  if (studentErr) throw studentErr;

  interface StudentRaw {
    id: string;
    registration_no: string | null;
    first_name: string;
    middle_name: string | null;
    last_name: string;
    gender: string;
    class_id: string;
    stream_id: string | null;
    stream: { name: string }[] | { name: string } | null;
  }

  const studentRows = (studentData ?? []) as unknown as StudentRaw[];
  const studentIds = studentRows.map((s) => s.id);

  // Batch student ids (100 per request) so a class of 1000 students
  // is fetched reliably instead of one oversized `.in()` filter.
  const studentSubjects = new Map<string, Set<string>>();
  const BATCH_SIZE = 100;
  for (let i = 0; i < studentIds.length; i += BATCH_SIZE) {
    const batch = studentIds.slice(i, i + BATCH_SIZE);
    const { data, error } = await supabase
      .from("student_subjects")
      .select("student_id, subject_id")
      .eq("academic_year", examYear)
      .in("student_id", batch);
    if (error) throw error;
    for (const row of data ?? []) {
      const set = studentSubjects.get(row.student_id) ?? new Set<string>();
      set.add(row.subject_id);
      studentSubjects.set(row.student_id, set);
    }
  }

  const studentsByClass = new Map<string, ExamAttendanceStudent[]>();
  for (const raw of studentRows) {
    const stream = Array.isArray(raw.stream) ? raw.stream[0] : raw.stream;
    const list = studentsByClass.get(raw.class_id) ?? [];
    list.push({
      student_id: raw.id,
      registration_no: raw.registration_no,
      first_name: raw.first_name,
      middle_name: raw.middle_name,
      last_name: raw.last_name,
      gender: raw.gender,
      stream_id: raw.stream_id,
      stream_name: raw.stream_id ? stream?.name ?? "—" : "Haijafungwa",
      subjects: Array.from(studentSubjects.get(raw.id) ?? []),
    });
    studentsByClass.set(raw.class_id, list);
  }

  const classes: ExamAttendanceClass[] = detail.classes.map((c) => ({
    class_id: c.id,
    class_name: c.name,
    subjects: c.subjects.map((s) => ({ subject_id: s.id, code: s.code, name: s.name })),
    students: (studentsByClass.get(c.id) ?? []).sort(
      (a, b) => a.last_name.localeCompare(b.last_name) || a.first_name.localeCompare(b.first_name),
    ),
  }));

  return { classes };
}

// ── ISAL (Individual Subject Attendance List) ─────────────
// On-demand roster for one subject of one exam. Loads only the
// columns the printed sheet needs, in 500-row chunks so large
// classes never hit the Supabase per-request row limit.

export interface IsalStudent {
  student_id: string;
  registration_no: string | null;
  first_name: string;
  middle_name: string | null;
  last_name: string;
  gender: string;
  class_id: string;
  stream_id: string | null;
  stream_name: string;
}

export async function fetchIsalRoster(examId: string, subjectId: string): Promise<IsalStudent[]> {
  const [classRelResult, examResult] = await Promise.all([
    supabase
      .from("exam_class_subjects")
      .select("class_id")
      .eq("exam_id", examId)
      .eq("subject_id", subjectId),
    supabase.from("exams").select("start_date").eq("id", examId).maybeSingle(),
  ]);
  const classRels = classRelResult.data;
  if (classRelResult.error) throw classRelResult.error;
  if (examResult.error) throw examResult.error;
  const examYear = examYearOf(examResult.data?.start_date ?? null);

  const classIds = Array.from(new Set((classRels ?? []).map((row) => row.class_id as string)));
  if (classIds.length === 0) return [];

  interface RawIsalStudent {
    id: string;
    registration_no: string | null;
    first_name: string;
    middle_name: string | null;
    last_name: string;
    gender: string;
    class_id: string;
    stream_id: string | null;
    stream: { name: string }[] | { name: string } | null;
  }

  const CHUNK = 500;
  const students: IsalStudent[] = [];
  let from = 0;

  for (;;) {
    const { data, error } = await supabase
      .from("students")
      .select(
        "id, registration_no, first_name, middle_name, last_name, gender, class_id, stream_id, stream:streams(name), student_subjects!inner(subject_id)",
      )
      .eq("student_subjects.subject_id", subjectId)
      .eq("student_subjects.academic_year", examYear)
      .in("class_id", classIds)
      .or(studentsForExamYearFilter(examYear))
      .order("registration_no", { ascending: true, nullsFirst: false })
      .order("last_name", { ascending: true })
      .order("first_name", { ascending: true })
      .order("id", { ascending: true })
      .range(from, from + CHUNK - 1);
    if (error) throw error;

    const batch = (data ?? []) as unknown as RawIsalStudent[];
    for (const raw of batch) {
      const stream = Array.isArray(raw.stream) ? raw.stream[0] : raw.stream;
      students.push({
        student_id: raw.id,
        registration_no: raw.registration_no,
        first_name: raw.first_name,
        middle_name: raw.middle_name,
        last_name: raw.last_name,
        gender: raw.gender,
        class_id: raw.class_id,
        stream_id: raw.stream_id,
        stream_name: raw.stream_id ? stream?.name ?? "—" : "—",
      });
    }

    if (batch.length < CHUNK) break;
    from += CHUNK;
  }

  return students;
}

// ---------------------------------------------------------------
// Grading settings (NECTA boundaries stored as JSON in academic_settings)
// ---------------------------------------------------------------
const GRADE_BOUNDARIES_KEY = "grade_boundaries";
const DIVISION_RANGES_KEY = "division_ranges";
const COMPETENCY_THRESHOLDS_KEY = "competency_thresholds";

function parseJson<T>(raw: string | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function fetchGradingSettings(): Promise<GradingSettings> {
  const { data, error } = await supabase
    .from("academic_settings")
    .select("key, value")
    .in("key", [GRADE_BOUNDARIES_KEY, DIVISION_RANGES_KEY, COMPETENCY_THRESHOLDS_KEY]);
  if (error) throw error;

  const map = new Map<string, string>();
  for (const row of data ?? []) map.set(row.key, row.value);

  return {
    gradeBoundaries: parseJson<GradeBoundary[]>(map.get(GRADE_BOUNDARIES_KEY), DEFAULT_GRADE_BOUNDARIES),
    divisionRanges: parseJson<DivisionRange[]>(map.get(DIVISION_RANGES_KEY), DEFAULT_DIVISION_RANGES),
    competencyThresholds: parseJson<CompetencyThreshold[]>(map.get(COMPETENCY_THRESHOLDS_KEY), DEFAULT_COMPETENCY_THRESHOLDS),
  };
}

export async function saveGradingSettings(settings: GradingSettings): Promise<void> {
  const rows = [
    { key: GRADE_BOUNDARIES_KEY, value: JSON.stringify(settings.gradeBoundaries) },
    { key: DIVISION_RANGES_KEY, value: JSON.stringify(settings.divisionRanges) },
    { key: COMPETENCY_THRESHOLDS_KEY, value: JSON.stringify(settings.competencyThresholds) },
  ];
  for (const row of rows) {
    const { error } = await supabase.from("academic_settings").upsert(row, { onConflict: "key" });
    if (error) throw error;
  }
}

// ---------------------------------------------------------------
// School info (persisted in academic_settings)
// ---------------------------------------------------------------
export interface SchoolInfo {
  council: string;
  district: string;
  name: string;
  address: string;
  unionLogo: string;
  schoolLogo: string;
}

export const DEFAULT_SCHOOL_INFO: SchoolInfo = {
  council: "",
  district: "",
  name: "AMALI SCHOOL",
  address: "",
  unionLogo: "",
  schoolLogo: "",
};

const SCHOOL_COUNCIL_KEY = "school_council";
const SCHOOL_DISTRICT_KEY = "school_district";
const SCHOOL_NAME_KEY = "school_name";
const SCHOOL_ADDRESS_KEY = "school_address";
const UNION_LOGO_KEY = "union_logo";
const SCHOOL_LOGO_KEY = "school_logo";

export async function fetchSchoolInfo(): Promise<SchoolInfo> {
  const { data, error } = await supabase
    .from("academic_settings")
    .select("key, value")
    .in("key", [SCHOOL_COUNCIL_KEY, SCHOOL_DISTRICT_KEY, SCHOOL_NAME_KEY, SCHOOL_ADDRESS_KEY, UNION_LOGO_KEY, SCHOOL_LOGO_KEY]);
  if (error) throw error;
  const map = new Map<string, string>();
  for (const row of data ?? []) map.set(row.key, row.value);
  return {
    council: map.get(SCHOOL_COUNCIL_KEY) ?? DEFAULT_SCHOOL_INFO.council,
    district: map.get(SCHOOL_DISTRICT_KEY) ?? DEFAULT_SCHOOL_INFO.district,
    name: map.get(SCHOOL_NAME_KEY) ?? DEFAULT_SCHOOL_INFO.name,
    address: map.get(SCHOOL_ADDRESS_KEY) ?? DEFAULT_SCHOOL_INFO.address,
    unionLogo: map.get(UNION_LOGO_KEY) ?? DEFAULT_SCHOOL_INFO.unionLogo,
    schoolLogo: map.get(SCHOOL_LOGO_KEY) ?? DEFAULT_SCHOOL_INFO.schoolLogo,
  };
}

export async function saveSchoolInfo(info: SchoolInfo): Promise<void> {
  const rows = [
    { key: SCHOOL_COUNCIL_KEY, value: info.council },
    { key: SCHOOL_DISTRICT_KEY, value: info.district },
    { key: SCHOOL_NAME_KEY, value: info.name },
    { key: SCHOOL_ADDRESS_KEY, value: info.address },
    { key: UNION_LOGO_KEY, value: info.unionLogo },
    { key: SCHOOL_LOGO_KEY, value: info.schoolLogo },
  ];
  for (const row of rows) {
    const { error } = await supabase.from("academic_settings").upsert(row, { onConflict: "key" });
    if (error) throw error;
  }
}

// ---------------------------------------------------------------
// WhatsApp links appended to the results SMS (persisted in academic_settings)
// ---------------------------------------------------------------
export async function fetchWhatsappLinks(): Promise<WhatsappLinks> {
  const { data, error } = await supabase
    .from("academic_settings")
    .select("key, value")
    .in("key", [RESULTS_WHATSAPP_LINK_KEY, PARENTS_WHATSAPP_GROUP_KEY]);
  if (error) throw error;
  const map = new Map<string, string>();
  for (const row of data ?? []) map.set(row.key, row.value);
  return {
    results: map.get(RESULTS_WHATSAPP_LINK_KEY) ?? DEFAULT_WHATSAPP_LINKS.results,
    parentsGroup: map.get(PARENTS_WHATSAPP_GROUP_KEY) ?? DEFAULT_WHATSAPP_LINKS.parentsGroup,
  };
}

export async function saveWhatsappLinks(links: WhatsappLinks): Promise<void> {
  const rows = [
    { key: RESULTS_WHATSAPP_LINK_KEY, value: links.results.trim() },
    { key: PARENTS_WHATSAPP_GROUP_KEY, value: links.parentsGroup.trim() },
  ];
  for (const row of rows) {
    const { error } = await supabase.from("academic_settings").upsert(row, { onConflict: "key" });
    if (error) throw error;
  }
}
