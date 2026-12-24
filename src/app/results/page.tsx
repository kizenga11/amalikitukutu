"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";

interface PublicExam {
  id: string;
  name: string;
  start_date: string;
  end_date: string;
  academic_year: string;
}

interface PublicSubject {
  subject_code: string;
  subject_name: string;
  score: number | null;
  grade: string;
  points: number;
  is_absent: boolean;
}

interface PublicStudent {
  student_id: string;
  name: string;
  registration_no: string | null;
  gender: string;
  class_name: string;
  stream_name: string;
  rank: number;
  avg: number | null;
  grade: string;
  points: number | null;
  division: string;
  divisionCode: string;
  incomplete: boolean;
  subjects: PublicSubject[];
}

interface ResultsPayload {
  exam: PublicExam;
  students: PublicStudent[];
}

function displayNumber(value: number | null | undefined): string {
  return value === null || value === undefined ? "—" : Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function genderLabel(value: string): string {
  const normalized = value.toLowerCase();
  return normalized.startsWith("f") ? "F" : normalized.startsWith("m") ? "M" : value;
}

function formatDate(value: string): string {
  const d = new Date(`${value}T00:00:00`);
  return Number.isNaN(d.getTime())
    ? value
    : d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function formatDateRange(start: string, end: string): string {
  const d1 = formatDate(start);
  const d2 = formatDate(end);
  return end && end !== start ? `${d1} – ${d2}` : d1;
}

function registrationNumber(student: PublicStudent): string {
  return student.registration_no ?? "—";
}

function ResultsView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [exams, setExams] = useState<PublicExam[]>([]);
  const [academicYears, setAcademicYears] = useState<string[]>([]);
  const [activeYear, setActiveYear] = useState("");
  const [selectedYear, setSelectedYear] = useState("");
  const [selectedExamId, setSelectedExamId] = useState("");
  const [data, setData] = useState<ResultsPayload | null>(null);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingResults, setLoadingResults] = useState(false);
  const [search, setSearch] = useState("");
  const [selectedStudentId, setSelectedStudentId] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 8000);
    fetch("/api/public-exams", { signal: controller.signal })
      .then((res) => res.json())
      .then((payload: { exams?: PublicExam[]; years?: string[]; activeYear?: string }) => {
        const list = Array.isArray(payload.exams) ? payload.exams : [];
        const active = payload.activeYear ?? "";
        const yearSet = new Set<string>(
          Array.isArray(payload.years) && payload.years.length > 0
            ? payload.years
            : list.map((exam) => exam.academic_year),
        );
        if (active) yearSet.add(active);
        const years = Array.from(yearSet)
          .filter((year) => /^\d{4}$/.test(year))
          .sort((a, b) => b.localeCompare(a));

        const requestedExamId = searchParams.get("exam") ?? "";
        const requestedExam = list.find((exam) => exam.id === requestedExamId);
        const requestedYear = searchParams.get("year") ?? "";
        const activeHasExams = list.some((exam) => exam.academic_year === active);
        const initialYear =
          requestedYear && years.includes(requestedYear)
            ? requestedYear
            : requestedExam?.academic_year || (activeHasExams ? active : "") || years[0] || "";
        const initialExams = list.filter((exam) => exam.academic_year === initialYear);
        const initialExamId =
          requestedExam && requestedExam.academic_year === initialYear
            ? requestedExam.id
            : initialExams[0]?.id ?? "";

        setExams(list);
        setAcademicYears(years);
        setActiveYear(active);
        setSelectedYear(initialYear);
        setSelectedExamId(initialExamId);
      })
      .catch(() => setError("Could not load exams."))
      .finally(() => {
        window.clearTimeout(timeout);
        setLoadingList(false);
      });
    return () => {
      controller.abort();
      window.clearTimeout(timeout);
    };
  }, [searchParams]);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const requestTimeout = window.setTimeout(() => controller.abort(), 15000);
    (async () => {
      await Promise.resolve();
      if (!active) return;
      setSelectedStudentId("");
      if (!selectedExamId) {
        setData(null);
        setLoadingResults(false);
        return;
      }
      setLoadingResults(true);
      setError("");
      try {
        const params = new URLSearchParams({ examId: selectedExamId });
        const res = await fetch(`/api/public-results?${params.toString()}`, { signal: controller.signal });
        const payload: Partial<ResultsPayload> & { error?: string } = await res.json();
        if (!active) return;
        if (!payload || !Array.isArray(payload.students)) {
          setData(null);
          if (payload.error) setError(payload.error);
          return;
        }
        setData(payload as ResultsPayload);
      } catch {
        if (active) setError("Could not load results for this exam.");
      } finally {
        window.clearTimeout(requestTimeout);
        if (active) setLoadingResults(false);
      }
    })();
    return () => {
      active = false;
      controller.abort();
      window.clearTimeout(requestTimeout);
    };
  }, [selectedExamId]);

  const yearExams = useMemo(
    () => exams.filter((exam) => exam.academic_year === selectedYear),
    [exams, selectedYear],
  );

  const selectExam = useCallback(
    (examId: string) => {
      const exam = exams.find((item) => item.id === examId);
      setSelectedExamId(examId);
      if (exam) setSelectedYear(exam.academic_year);
      if (!examId) {
        setData(null);
        setSelectedStudentId("");
      }
      const url = new URL(window.location.href);
      if (exam) {
        url.searchParams.set("year", exam.academic_year);
        url.searchParams.set("exam", examId);
      } else {
        url.searchParams.delete("exam");
      }
      window.history.replaceState({}, "", url.toString());
    },
    [exams],
  );

  const changeYear = useCallback(
    (year: string) => {
      const firstExamId = exams.find((exam) => exam.academic_year === year)?.id ?? "";
      setSelectedYear(year);
      setSelectedExamId(firstExamId);
      setData(null);
      setSelectedStudentId("");
      setError("");
      const url = new URL(window.location.href);
      url.searchParams.set("year", year);
      if (firstExamId) url.searchParams.set("exam", firstExamId);
      else url.searchParams.delete("exam");
      window.history.replaceState({}, "", url.toString());
    },
    [exams],
  );

  const keyword = search.trim().toLowerCase();
  const filtered = useMemo(
    () =>
      keyword.length < 2
        ? []
        : (data?.students ?? []).filter((student) =>
            (student.registration_no ?? "").toLowerCase().includes(keyword),
          ),
    [data, keyword],
  );

  const topStudents = useMemo(
    () =>
      (data?.students ?? [])
        .filter((student) => !student.incomplete && student.rank > 0)
        .sort((a, b) => a.rank - b.rank)
        .slice(0, 3),
    [data],
  );

  const selectedStudent = data?.students.find((student) => student.student_id === selectedStudentId) ?? null;

  return (
    <div className="site-landing">
      <header className="site-header">
        <div className="container header-flex">
          <div className="logo">
            <Link href="/" aria-label="Amali Kitukutu home">
              {/* eslint-disable-next-line @next/next/no-img-element -- static brand asset, sized by CSS */}
              <img src="/assets/logo.png" alt="Amali Kitukutu Logo" />
            </Link>
            <div className="logo-text">
              <strong>Amali Kitukutu</strong>
              <span>Kitukutu Technical Secondary School</span>
            </div>
          </div>
          <nav className="nav-desktop">
            <ul>
              <li><Link href="/">Home</Link></li>
              <li><Link href="/#results">Results</Link></li>
              <li><Link href="/login" className="login-btn"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" width="14" height="14"><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg> Staff Login</Link></li>
              <li><Link href="/student/login" className="login-btn login-btn--student"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" width="14" height="14"><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg> Student Login</Link></li>
            </ul>
          </nav>
        </div>
      </header>

      <section className="results-section results-section-public" id="results">
        <div className="results-container">
          <div className="results-header">
            <button type="button" className="results-back" onClick={() => router.push("/")}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" width="16" height="16" aria-hidden="true"><line x1="19" y1="12" x2="5" y2="12" /><polyline points="12 19 5 12 12 5" /></svg>
              Rudi kwenye Tovuti
            </button>
            <h2 className="results-title">Matokeo ya Mitihani</h2>
            <p className="results-subtitle">Chagua mwaka wa masomo na mtihani, kisha tafuta kwa namba ya usajili. Mwaka ukibadilika, matokeo yanaonyesha darasa na mkondo mwanafunzi alikuwa nao mwaka huo.</p>
          </div>

          <div className="results-filters">
            <div className="results-search-wrap">
              <label className="res-select-label" htmlFor="public-results-year">Mwaka wa masomo</label>
              <select
                id="public-results-year"
                className="results-exam-select"
                value={selectedYear}
                onChange={(event) => changeYear(event.target.value)}
                disabled={loadingList || academicYears.length === 0}
              >
                {loadingList ? (
                  <option>Inapakia miaka…</option>
                ) : academicYears.length === 0 ? (
                  <option value="">Hakuna mitihani iliyochapishwa</option>
                ) : (
                  academicYears.map((year) => (
                    <option key={year} value={year}>
                      {year}{year === activeYear ? " (ya sasa)" : ""}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className="results-search-wrap">
              <label className="res-select-label" htmlFor="public-results-exam">Mtihani</label>
              <select
                id="public-results-exam"
                className="results-exam-select"
                value={selectedExamId}
                onChange={(event) => selectExam(event.target.value)}
                disabled={loadingList || yearExams.length === 0}
              >
                {loadingList ? (
                  <option>Inapakia mitihani…</option>
                ) : yearExams.length === 0 ? (
                  <option value="">Hakuna mitihani kwa mwaka huu</option>
                ) : (
                  yearExams.map((exam) => (
                    <option key={exam.id} value={exam.id}>
                      {exam.name} ({formatDateRange(exam.start_date, exam.end_date)})
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          <div className="results-search-box">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" width="18" height="18" aria-hidden="true"><circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" /></svg>
            <input
              type="search"
              placeholder="Tafuta kwa namba ya usajili (mf. S7811/0001)…"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setSelectedStudentId("");
              }}
              className="results-search-input"
              disabled={!selectedExamId}
            />
          </div>

          {loadingResults ? (
            <div className="results-loading">Inapakia matokeo…</div>
          ) : error ? (
            <div className="results-empty"><p style={{ fontSize: 15, fontWeight: 600, color: "#495057" }}>{error}</p></div>
          ) : !data || data.students.length === 0 ? (
            <div className="results-empty">
              <p style={{ fontSize: 15, fontWeight: 600, color: "#495057", marginBottom: 6 }}>Hakuna matokeo kwa mtihani huu</p>
              <p style={{ fontSize: 13 }}>Matokeo ya mitihani yataonekana hapa baada ya kuchapishwa.</p>
            </div>
          ) : (
            <>
              {topStudents.length > 0 && (
                <section className="best-student-section" aria-label="Mwanafunzi Bora">
                  <div className="best-student-header">
                    <span className="best-student-trophy" aria-hidden="true">🏆</span>
                    <div>
                      <h3>Mwanafunzi Bora</h3>
                      <p>{data.exam.name} · {formatDateRange(data.exam.start_date, data.exam.end_date)}</p>
                    </div>
                    <span className="best-student-badge">Best Students</span>
                  </div>
                  <div className="best-student-grid">
                    {topStudents.map((student, index) => (
                      <article key={student.student_id} className={`best-student-card best-student-card--${index + 1}`}>
                        <div className="best-student-top">
                          <span className="best-student-rank">#{student.rank}</span>
                          <span className="best-student-medal" aria-hidden="true">{index === 0 ? "🥇" : index === 1 ? "🥈" : "🥉"}</span>
                        </div>
                        <h4 className="best-student-name">{student.name}</h4>
                        <p className="best-student-meta">
                          {registrationNumber(student)} · {student.class_name}{student.stream_name && student.stream_name !== "—" ? ` · ${student.stream_name}` : ""}
                        </p>
                        <div className="best-student-stats">
                          <div><span>Wastani</span><strong>{displayNumber(student.avg)}%</strong></div>
                          <div><span>Daraja</span><strong>{student.divisionCode}</strong></div>
                        </div>
                        <button
                          type="button"
                          className="best-student-view"
                          onClick={() => {
                            setSearch(student.registration_no ?? "");
                            setSelectedStudentId(student.student_id);
                          }}
                        >
                          Tazama matokeo →
                        </button>
                      </article>
                    ))}
                  </div>
                </section>
              )}

              {search.trim().length < 2 ? (
                <div className="results-empty">
                  <p style={{ fontSize: 15, fontWeight: 600, color: "#495057", marginBottom: 6 }}>Andika namba ya usajili</p>
                  <p style={{ fontSize: 13 }}>Weka angalau herufi au tarakimu 2 za namba ya usajili ili kutafuta matokeo ya mwanafunzi.</p>
                </div>
              ) : !selectedStudent ? (
                <>
                  <p className="results-hint">{filtered.length > 0 ? `Wanafunzi ${filtered.length} — bonyeza namba ya usajili ili kuona matokeo` : "Hakuna mwanafunzi anayefanana na namba hiyo."}</p>
                  <div className="results-list">
                    {filtered.map((student) => (
                      <button
                        key={student.student_id}
                        type="button"
                        className="results-student-btn"
                        onClick={() => setSelectedStudentId(student.student_id)}
                      >
                        <span className="results-student-name">{registrationNumber(student)}</span>
                        <span className="results-student-meta">{student.name} · {student.class_name}{student.stream_name && student.stream_name !== "—" ? ` · ${student.stream_name}` : ""}</span>
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <div className="results-slip">
                  <div className="slip-head">
                    <div>
                      <h3 className="slip-title">Matokeo ya Mwanafunzi</h3>
                      <p className="slip-exam">{data.exam.name} — {formatDateRange(data.exam.start_date, data.exam.end_date)}</p>
                    </div>
                    <button
                      type="button"
                      className="slip-close"
                      onClick={() => setSelectedStudentId("")}
                      aria-label="Back to student list"
                    >
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" width="16" height="16"><path d="m12 19-7-7 7-7" /><path d="M19 12H5" /></svg>
                      Waliotangulia
                    </button>
                  </div>

                  <div className="slip-student">{selectedStudent.name} · {registrationNumber(selectedStudent)}</div>
                  <p className="slip-meta">
                    {selectedStudent.class_name}{selectedStudent.stream_name && selectedStudent.stream_name !== "—" ? ` · ${selectedStudent.stream_name}` : ""} · {genderLabel(selectedStudent.gender)} · Nafasi ya {selectedStudent.incomplete ? "—" : `#${selectedStudent.rank}`}
                  </p>

                  <div className="slip-summary">
                    <div><span>Average (%)</span><strong>{displayNumber(selectedStudent.avg)}</strong></div>
                    <div><span>Grade</span><strong>{selectedStudent.grade}</strong></div>
                    <div><span>Points</span><strong>{displayNumber(selectedStudent.points)}</strong></div>
                    <div><span>Division</span><strong>{selectedStudent.incomplete ? "INC" : selectedStudent.divisionCode}</strong></div>
                  </div>

                  <div className="slip-table-wrap">
                    <table className="slip-table">
                      <thead>
                        <tr><th>#</th><th>Subject</th><th>Score</th><th>Grade</th><th>Pts</th></tr>
                      </thead>
                      <tbody>
                        {selectedStudent.subjects.map((subject, index) => (
                          <tr key={`${subject.subject_code}-${index}`}>
                            <td>{index + 1}</td>
                            <td><strong>{subject.subject_code}</strong> — {subject.subject_name}</td>
                            <td>{subject.is_absent ? "ABS" : displayNumber(subject.score)}</td>
                            <td>{subject.grade}</td>
                            <td>{subject.grade === "ABS" ? "—" : subject.points}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {selectedStudent && (
                <div className="results-empty results-choose-another">
                  <p>Una matokeo mengine? Chagua mtihani mwingine hapo juu kuona matokeo ya mtihani huo.</p>
                </div>
              )}
            </>
          )}
        </div>
      </section>

      <footer className="footer">
        <div className="container">
          <div className="footer-bottom">© 2026 Amali Kitukutu Technical School School Management System | All Rights Reserved</div>
        </div>
      </footer>
    </div>
  );
}

export default function ResultsPage() {
  return (
    <Suspense fallback={<div className="site-landing"><section className="results-section" style={{ minHeight: "50vh", display: "grid", placeItems: "center" }}><p>Inapakia…</p></section></div>}>
      <ResultsView />
    </Suspense>
  );
}
