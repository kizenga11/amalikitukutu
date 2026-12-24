import type { SupabaseClient } from "@supabase/supabase-js";
import { studentsForExamYearFilter } from "./active-year";

/** Marks row with the historical class/stream placement of each student. */
export interface ExamMarkSnapshotRow {
  student_id: string;
  class_id: string | null;
  stream_id: string | null;
  subject_id: string;
  theory_score: number | null;
  practical_score: number | null;
  is_absent: boolean | null;
}

export interface ExamRosterPlacement {
  class_id: string;
  stream_id: string | null;
  stream_name: string;
}

export type ExamRosterStudent<T extends { id: string }> = T & ExamRosterPlacement;

/** Read all marks of one exam, including the class/stream each student sat in. */
export async function fetchExamMarkSnapshot(
  client: SupabaseClient,
  examId: string,
): Promise<ExamMarkSnapshotRow[]> {
  const PAGE = 1000;
  const rows: ExamMarkSnapshotRow[] = [];
  let from = 0;
  for (;;) {
    const { data, error } = await client
      .from("exam_marks")
      .select(
        "student_id, class_id, stream_id, subject_id, theory_score, practical_score, is_absent",
      )
      .eq("exam_id", examId)
      .order("student_id")
      .order("subject_id")
      .range(from, from + PAGE - 1);
    if (error) throw error;
    const batch = (data ?? []) as unknown as ExamMarkSnapshotRow[];
    rows.push(...batch);
    if (batch.length < PAGE) break;
    from += PAGE;
  }
  return rows;
}

/**
 * Students who sat an exam, using their class and stream from the exam_marks
 * snapshot. `students.class_id` only holds the student's current form, so it
 * cannot be used for past exams after promotion.
 */
export async function fetchExamRosterStudents<T extends { id: string }>(
  client: SupabaseClient,
  examYear: string,
  snapshot: Pick<ExamMarkSnapshotRow, "student_id" | "class_id" | "stream_id">[],
  select: string,
  allowedClassIds?: string[],
): Promise<ExamRosterStudent<T>[]> {
  const classByStudent = new Map<string, string>();
  const streamByStudent = new Map<string, string | null>();
  for (const row of snapshot) {
    if (row.class_id && !classByStudent.has(row.student_id)) {
      classByStudent.set(row.student_id, row.class_id);
    }
    if (!streamByStudent.has(row.student_id)) {
      streamByStudent.set(row.student_id, row.stream_id);
    }
  }

  const studentIds = [...classByStudent.keys()].filter(
    (id) => !allowedClassIds || allowedClassIds.includes(classByStudent.get(id) ?? ""),
  );
  if (studentIds.length === 0) return [];

  const rawStudents: T[] = [];
  for (let i = 0; i < studentIds.length; i += 100) {
    const batch = studentIds.slice(i, i + 100);
    const { data, error } = await client
      .from("students")
      .select(select)
      .in("id", batch)
      .or(studentsForExamYearFilter(examYear));
    if (error) throw error;
    rawStudents.push(...((data ?? []) as unknown as T[]));
  }

  const { data: streamRows, error: streamError } = await client
    .from("streams")
    .select("id, name");
  if (streamError) throw streamError;
  const streamNames = new Map<string, string>(
    (streamRows ?? []).map((row) => [row.id as string, row.name as string]),
  );

  return rawStudents.map((raw) => {
    const streamId = streamByStudent.get(raw.id) ?? null;
    return {
      ...raw,
      class_id: classByStudent.get(raw.id) ?? "",
      stream_id: streamId,
      stream_name: (streamId && streamNames.get(streamId)) || "—",
    };
  });
}
